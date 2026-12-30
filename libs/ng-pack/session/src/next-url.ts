import { safeRelativePath } from '@telperion/js-utils/url/safe-relative-path';

/**
 * Where to go after a sign-in: `next`, when it is an address of this app, else `fallback`. `next` comes from the URL,
 * so anybody can put another site there.
 *
 * ```ts
 * router.navigateByUrl(nextUrl(route.snapshot.queryParamMap.get('next'), '/'));
 * ```
 */
export function nextUrl(next: string | null | undefined, fallback: string): string {
  return safeRelativePath(next, { fallback });
}
