package mcp

import (
	"context"
	"errors"

	sdk "github.com/modelcontextprotocol/go-sdk/mcp"
	"github.com/telperiontech/telperion/apps/beacon/internal/access"
	"github.com/telperiontech/telperion/apps/beacon/internal/remote"
	"github.com/telperiontech/telperion/apps/beacon/internal/report"
)

// tool is one MCP tool, listed only for tokens with all its scopes.
type tool struct {
	add    func(*sdk.Server, client)
	scopes []access.Scope
}

func (t tool) allowed(p access.Policy) bool {
	for _, s := range t.scopes {
		if !p.Has(s) {
			return false
		}
	}
	return true
}

// tools are all of Beacon's tools (the SDK lists them by name).
var tools = []tool{
	{addOverview, read},
	{addPackage, read},
	{addChangelog, read},
	{addRecipes, read},
	{addRuns, read},
	{addRun, read},
	{addStepLog, []access.Scope{access.Logs, access.Read}},
	{addPreview, []access.Scope{access.Start}},
	{addStart, []access.Scope{access.Start}},
	{addCancel, []access.Scope{access.Control}},
	{addResume, []access.Scope{access.Control}},
}

// read is the scope of the read tools; step_log reads the run first.
var read = []access.Scope{access.Read}

// none is the input of a tool without arguments.
type none struct{}

// answer is what a tool's work gives: text written for the model. There is
// no structured content: Claude Code shows a model the structured content in
// place of the text when a tool sends both, and scripts that want JSON call
// /api/v1.
type answer struct{ text string }

// handler adapts a tool's work to the SDK: an API error answers as a tool
// error the model can read (with the refusals and the current preview of a
// start that did not start).
func handler[In any](c client, work func(context.Context, client, In) (answer, error)) sdk.ToolHandlerFor[In, any] {
	return func(ctx context.Context, _ *sdk.CallToolRequest, in In) (*sdk.CallToolResult, any, error) {
		a, err := work(ctx, c, in)
		var apiErr *remote.Error
		switch {
		case errors.As(err, &apiErr):
			return &sdk.CallToolResult{IsError: true, Content: text(report.Error(apiErr))}, nil, nil
		case err != nil:
			return nil, nil, err
		}
		return &sdk.CallToolResult{Content: text(a.text)}, nil, nil
	}
}

func text(s string) []sdk.Content { return []sdk.Content{&sdk.TextContent{Text: s}} }

// readOnly marks a tool that changes nothing.
func readOnly(t *sdk.Tool) *sdk.Tool {
	t.Annotations = &sdk.ToolAnnotations{ReadOnlyHint: true}
	return t
}

func boolPtr(b bool) *bool { return &b }
