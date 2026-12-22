package power

import (
	"context"
	"testing"
	"testing/fstest"

	"github.com/telperiontech/telperion/apps/switchyard/internal/machines"
)

func TestPmset(t *testing.T) {
	for out, want := range map[string]machines.Power{
		"Now drawing from 'AC Power'\n -InternalBattery-0 (id=1)\t100%; charged; 0:00 remaining present: true\n": ac,
		"Now drawing from 'AC Power'\n": ac,
		"Now drawing from 'Battery Power'\n -InternalBattery-0 (id=1)\t80%; discharging; 5:10 remaining present: true\n": battery,
		"Now drawing from 'UPS Power'\n": battery,
		"":                               unknown,
	} {
		if got, err := parsePmset(out); got != want || (err != nil) != (want == unknown) {
			t.Errorf("%q = %q, %v; want %q", out, got, err, want)
		}
	}
}

func TestSysfs(t *testing.T) {
	supply := func(name string, attributes ...string) fstest.MapFS {
		fs := fstest.MapFS{}
		for i := 0; i < len(attributes); i += 2 {
			fs[name+"/"+attributes[i]] = &fstest.MapFile{Data: []byte(attributes[i+1] + "\n")}
		}
		return fs
	}
	join := func(all ...fstest.MapFS) fstest.MapFS {
		out := fstest.MapFS{}
		for _, fs := range all {
			for k, v := range fs {
				out[k] = v
			}
		}
		return out
	}
	mains := func(online string) fstest.MapFS { return supply("AC", "type", "Mains", "online", online) }
	bat := func(status string) fstest.MapFS { return supply("BAT0", "type", "Battery", "status", status) }
	mouse := supply("hidpp_battery_0", "type", "Battery", "scope", "Device", "status", "Discharging")

	for name, c := range map[string]struct {
		fs   fstest.MapFS
		want machines.Power
	}{
		"a VM":                            {fstest.MapFS{}, ac},
		"a desktop with a mouse":          {mouse, ac},
		"a laptop, plugged in":            {join(mains("1"), bat("Charging")), ac},
		"plugged in, held below full":     {join(mains("1"), bat("Not charging")), ac},
		"a weak charger":                  {join(mains("1"), bat("Discharging")), ac},
		"a laptop, unplugged":             {join(mains("0"), bat("Discharging")), battery},
		"just unplugged":                  {join(mains("0"), bat("Full")), battery},
		"USB-C power":                     {join(mains("0"), supply("ucsi", "type", "USB", "online", "1"), bat("Charging")), ac},
		"no supply listed, draining":      {bat("Discharging"), battery},
		"no supply listed, charging":      {bat("Charging"), ac},
		"unplugged, with a mouse as well": {join(mouse, mains("0"), bat("Discharging")), battery},
	} {
		if got, err := readSysfs(c.fs); got != c.want || err != nil {
			t.Errorf("%s = %q, %v; want %q", name, got, err, c.want)
		}
	}
}

func TestSystemPowerStatus(t *testing.T) {
	for _, c := range []struct {
		line, flag byte
		want       machines.Power
	}{{1, 128, ac}, {1, 8, ac}, {0, 1, battery}, {255, 128, ac}, {255, 255, unknown}, {0, 255, battery}} {
		if got, err := (systemPowerStatus{ACLineStatus: c.line, BatteryFlag: c.flag}).power(); got != c.want || (err != nil) != (c.want == unknown) {
			t.Errorf("line %d, flag %d = %q, %v; want %q", c.line, c.flag, got, err, c.want)
		}
	}
}

// TestRead reads this machine, whatever it is.
func TestRead(t *testing.T) {
	got, err := Read(context.Background())
	if err != nil {
		t.Fatal(err)
	}
	t.Logf("this machine runs on %s", got)
}
