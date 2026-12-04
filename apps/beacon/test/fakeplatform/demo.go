package main

// demoCatalog is a small product team's catalog, for the screenshots in the
// docs (test/screenshots): libraries, services on Coolify and behind
// http-checks, a worker without a target and two static sites. The bases put
// a failed build on top of notifier (every seventh version fails) and spread
// the other packages over the chain once the first new versions land.
func demoCatalog() catalogSpec {
	return catalogSpec{
		packages: []fakePkg{
			{name: "design-tokens", kind: npmLib, base: 12},
			{name: "ui-kit", kind: npmLib, base: 24},
			{name: "api-client", kind: npmLib, base: 17},
			{name: "form-utils", kind: npmLib, base: 9},
			{name: "icons", kind: npmLib, base: 31},
			{name: "web-app", kind: image, base: 15, deploy: "http"},
			{name: "billing-api", kind: image, base: 9, deploy: "coolify"},
			{name: "auth-service", kind: image, base: 12, deploy: "coolify"},
			{name: "gateway", kind: image, base: 11, deploy: "coolify"},
			{name: "notifier", kind: image, base: 14, deploy: "http"},
			{name: "worker", kind: image, base: 4},
			{name: "docs-site", kind: site, base: 5, deploy: "http"},
			{name: "marketing-site", kind: site, base: 8, deploy: "http"},
		},
		recipes: `
recipes:
  - name: design-system
    steps:
      tokens: { release: design-tokens, bump: minor }
      ui-kit-deps: { update-deps: { package: ui-kit, deps: [design-tokens], via: pr }, needs: [tokens] }
      ui-kit: { release: ui-kit, bump: minor, needs: [ui-kit-deps] }
      form-utils: { release: form-utils, bump: patch, needs: [tokens] }
      billing-live: { deploy: billing-api, target: coolify-main }
`,
	}
}
