// sponsorkit config for the sponsors image in the root README.
// Run by .github/workflows/sponsors.yml from this folder; the tokens come from
// the SPONSORKIT_GITHUB_TOKEN and SPONSORKIT_PATREON_TOKEN secrets.
// Patreon is enabled by its token alone. Presets copy sponsorkit's `tierPresets` so the config needs no import.
const preset = {
  xs: { avatar: { size: 25 }, boxWidth: 30, boxHeight: 30, container: { sidePadding: 30 } },
  base: { avatar: { size: 40 }, boxWidth: 48, boxHeight: 48, container: { sidePadding: 30 } },
  medium: { avatar: { size: 50 }, boxWidth: 80, boxHeight: 90, container: { sidePadding: 20 }, name: { maxLength: 10 } },
  large: { avatar: { size: 70 }, boxWidth: 95, boxHeight: 115, container: { sidePadding: 20 }, name: { maxLength: 16 } },
  xl: { avatar: { size: 90 }, boxWidth: 120, boxHeight: 130, container: { sidePadding: 20 }, name: { maxLength: 20 } },
};

// sponsorkit writes an empty image when there are no sponsors; show an invitation instead.
const placeholder = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="80" viewBox="0 0 800 80">
  <text x="400" y="45" text-anchor="middle" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif" font-size="16" fill="#777">Be the first sponsor of Telperion</text>
</svg>
`;

export default {
  github: { login: 'telperiontech', type: 'organization' },
  sponsorsAutoMerge: true,
  outputDir: '.',
  cacheFile: '.cache.json',
  cacheFileSponsees: '.cache.sponsees.json',
  formats: ['svg'],
  width: 800,
  renderer: 'tiers',
  onSvgGenerated: (svg) => (svg.includes('<image') ? svg : placeholder),
  tiers: [
    { title: 'Past Sponsors', monthlyDollars: -1, preset: preset.xs },
    { title: 'Supporters', preset: preset.base },
    { title: 'Backers', monthlyDollars: 15, preset: preset.base },
    { title: "Maintainer's Circle", monthlyDollars: 50, preset: preset.medium },
    { title: 'Company Sponsors', monthlyDollars: 200, preset: preset.large },
    { title: 'Partners', monthlyDollars: 500, preset: preset.xl },
  ],
};
