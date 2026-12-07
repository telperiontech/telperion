import { uniqueId } from "@telperion/js-utils/unique-id";
import { useConstant } from "@telperion/react-utils/hooks/constant.hook";

/**
 * A unique ID, created once per component instance: for `id`/`htmlFor` pairs, ARIA attributes and keys.
 *
 * @example
 * ```tsx
 * const id = useUniqueId('email-');
 *
 * <label htmlFor={id}>Email</label>
 * <input id={id} />
 * ```
 *
 * @returns A number unique in the page, or a string of `prefix` and that number
 */
export function useUniqueId(): number;
export function useUniqueId(prefix: string): string;
export function useUniqueId(prefix?: string): string | number {
  return useConstant(() => uniqueId(prefix!));
}
