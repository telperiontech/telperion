package agent

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"time"
)

// Slots are a machine's job slots, over every owner whose jobs it runs.
type Slots struct {
	Busy     int
	Capacity int
	// Sets are its scale sets, by name.
	Sets map[string]ScaleSet
}

// ScaleSet is the part of the slots that takes one owner's jobs with one label.
type ScaleSet struct {
	Busy  int  // with a job, or starting for one
	Ready bool // connected to GitHub
}

// CapacitySource knows a machine's slots. runscaler is the only one so far;
// another autoscaler is another implementation.
type CapacitySource interface {
	Slots(ctx context.Context) (Slots, error)
}

// Runscaler reads the /healthz of runscaler (https://github.com/ysya/runscaler).
type Runscaler struct {
	URL    string
	Client *http.Client
}

// runscalerTimeout is short: it runs on the same machine.
const runscalerTimeout = 3 * time.Second

// Slots reads capacity.in_use and capacity.limit, and the scale sets.
func (r Runscaler) Slots(ctx context.Context) (Slots, error) {
	ctx, cancel := context.WithTimeout(ctx, runscalerTimeout)
	defer cancel()
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, r.URL, nil)
	if err != nil {
		return Slots{}, err
	}
	resp, err := r.Client.Do(req)
	if err != nil {
		return Slots{}, err
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return Slots{}, fmt.Errorf("%s answered %s", r.URL, resp.Status)
	}
	var health struct {
		Capacity *struct {
			Limit int `json:"limit"`
			InUse int `json:"in_use"`
		} `json:"capacity"`
		ScaleSets []struct {
			Name         string `json:"name"`
			Ready        bool   `json:"ready"`
			Busy         int    `json:"busy"`
			Provisioning int    `json:"provisioning"`
		} `json:"scale_sets"`
	}
	if err := json.NewDecoder(io.LimitReader(resp.Body, 1<<20)).Decode(&health); err != nil {
		return Slots{}, fmt.Errorf("%s: %w", r.URL, err)
	}
	if health.Capacity == nil {
		return Slots{}, errors.New(r.URL + " has no capacity in its answer; is it runscaler's /healthz?")
	}
	slots := Slots{Busy: health.Capacity.InUse, Capacity: health.Capacity.Limit, Sets: map[string]ScaleSet{}}
	for _, s := range health.ScaleSets {
		slots.Sets[s.Name] = ScaleSet{Busy: s.Busy + s.Provisioning, Ready: s.Ready}
	}
	return slots, nil
}
