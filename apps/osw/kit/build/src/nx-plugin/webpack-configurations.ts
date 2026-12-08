/** Development and production configurations of the docs remotes' webpack targets */
export const webpackConfigurations = {
	development: {
		extractLicenses: false,
		optimization: false,
		sourceMap: true,
		vendorChunk: true,
	},
	production: {
		fileReplacements: [],
		optimization: true,
		outputHashing: 'all',
		sourceMap: false,
		namedChunks: false,
		extractLicenses: true,
		vendorChunk: false,
	},
};
