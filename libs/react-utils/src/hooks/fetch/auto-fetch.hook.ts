/* eslint-disable @typescript-eslint/no-explicit-any */

import { BodyType, ParamType, QueryType, RequestType, useFetch } from "@telperion/react-utils/hooks/fetch/fetch.hook";
import { useLatestLoad } from "@telperion/react-utils/hooks/fetch/latest-load.hook";

/**
 * A custom hook for making HTTP requests with fetch and automatically fetching data.
 *
 * Example:
 * ```tsx
 * const [data, reload] = useAutoFetch('https://api.example.com/data/{id}', {
 *  params: { id: 123 },
 *  query: { search: searchString },
 * }, {items: [], total: 0}, [searchString]);
 * ```
 *
 * @param path The URL to which the request is sent.
 * @param request The request configuration object.
 * @param initialVal The initial value of the data.
 * @param reloadDeps The dependency array that reloads the data.
 * @param deps The dependency array
 * @returns The data, the function to reload the data, and the function to abort the request in flight.
 */
export function useAutoFetch<
  Res,
  ReqBody extends BodyType = undefined,
  ReqParams extends ParamType = undefined,
  ReqQuery extends QueryType = undefined
>(
  path: string,
  request: RequestType<Res, ReqBody, ReqParams, ReqQuery>,
  initialVal: Res,
  reloadDeps: any[] = [],
  deps: any[] = reloadDeps
) {
  const fetcher = useFetch(path, request, deps);

  return useLatestLoad(signal => fetcher({ ...request, signal }), initialVal, reloadDeps, deps);
}
