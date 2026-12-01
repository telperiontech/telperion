import { withoutTrailingSlash } from '@telperion/js-utils/url/without-trailing-slash';

/**
 * An app-relative API URL: `@@<service>/<path>` (authenticated) or `@<service>/<path>` (anonymous)
 */
export class ApiUrl {
  /** `@@` or `@`, the service name (empty for the default service) and the path with its query */
  static readonly #PATTERN = /^(@@?)([\w-]*)\/(.*)$/s;

  /**
   * @param authenticated Whether the request carries the access token (`@@`)
   * @param service The service name, `''` for the default service
   * @param path The path after the service, with its query and fragment, without a leading slash
   */
  constructor(readonly authenticated: boolean, readonly service: string, readonly path: string) {}

  /**
   * Reads an API URL, or `null` for any other URL
   */
  static parse(url: string): ApiUrl | null {
    const match = ApiUrl.#PATTERN.exec(url);

    return match ? new ApiUrl(match[1] === '@@', match[2], match[3]) : null;
  }

  /**
   * The full URL on a service's base URL
   */
  on(baseUrl: string): string {
    return `${withoutTrailingSlash(baseUrl)}/${this.path}`;
  }
}
