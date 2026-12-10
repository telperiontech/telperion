/**
 * `node:net` in the lab's Service Worker: `isIP`, the one function node-utils imports from it
 * (`HostAllowlist`, which `EnvField` imports). IPv6 is checked by the URL parser, which reads it in
 * brackets as a host.
 */
const IPV4 = /^(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}$/;
/** Each IP version with its test, in the order `isIP` tries them */
const VERSIONS = [
	[4, (input: string) => IPV4.test(input)],
	[6, (input: string) => input.includes(':') && URL.canParse(`http://[${input}]/`)],
] as const;

export const isIP = (input: string): 0 | 4 | 6 => VERSIONS.find(([, matches]) => matches(input))?.[0] ?? 0;
