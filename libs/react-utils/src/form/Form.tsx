import { DetailedHTMLProps, FormHTMLAttributes, forwardRef, PropsWithChildren, PropsWithoutRef, ReactElement, Ref, RefAttributes, useEffect, useImperativeHandle } from 'react';
import { DefaultValues, FormProvider, useForm, useWatch } from 'react-hook-form';
import { noop } from '@telperion/js-utils/function/noop';
import { usePrevious } from '@telperion/react-utils/hooks/previous.hook';
import { difference } from '@telperion/js-utils/array/difference';

type FormAttributes = Omit<DetailedHTMLProps<FormHTMLAttributes<HTMLFormElement>, HTMLFormElement>, 'onChange' | 'onSubmit'>;

/**
 * What a ref to {@link FormForwarded} exposes: sets a field's value from outside the form.
 */
export interface FormRef {
  /**
   * Sets the value of a field, as if the user had changed it.
   *
   * @param name - The field's `name`
   * @param value - The new value
   */
  setValue<T>(name: string, value: T): void;
}

/**
 * The props of {@link Form}: the attributes of a `<form>` element, and the form's value callbacks.
 *
 * @template T - The form's value: an object with a key per field name
 */
export interface FormProps<T extends Record<string, unknown>> extends FormAttributes {
  /** Called with the form's value when it is submitted and every field is valid */
  onSubmit?(data: T): void;
  /** Called with the form's value whenever a field changes it */
  onChange?(data: T): void;
  /** The initial value of each field */
  defaultValues?: DefaultValues<T>;
}

function isSameValue(a: unknown, b: unknown): boolean {
  if (a instanceof Array && b instanceof Array) {
    return !difference(a, b).length && !difference(b, a).length;
  }

  if (typeof a === 'object' && typeof b === 'object') {
    return JSON.stringify(a) === JSON.stringify(b);
  }

  return a === b;
}

/**
 * The ref `Form` can hand to `useImperativeHandle`: a ref, or `null`.
 *
 * Rendered without `forwardRef`, the second argument of a function component is not a ref (React passes
 * its legacy context), and `FormForwarded` without a `ref` gets `null`.
 */
function formHandle(ref: unknown): Ref<FormRef> {
  return typeof ref === 'function' || (typeof ref === 'object' && ref !== null && 'current' in ref) ? ref as Ref<FormRef> : null;
}

/**
 * A `<form>` on top of `react-hook-form`: provides the form context its {@link Field}s register in,
 * validates on every change, and reports the form's value through `onChange` and `onSubmit`.
 *
 * Use {@link FormForwarded} to set values from outside through a {@link FormRef}.
 *
 * @example
 * ```tsx
 * <Form<{ email: string }> defaultValues={{ email: '' }} onSubmit={(value) => save(value)}>
 *   <Field name="email" rules="email" required render={({ field }) => <input {...field} />} />
 *   <button>Save</button>
 * </Form>
 * ```
 *
 * @template T - The form's value: an object with a key per field name
 */
// eslint-disable-next-line @typescript-eslint/no-empty-object-type
export default function Form<T extends {}>({
  onSubmit = noop,
  onChange = noop,
  defaultValues,
  children,
  ...attributes
}: PropsWithChildren<FormProps<T>>, ref?: Ref<FormRef>) {
  const methods = useForm<T>({ mode: 'all', defaultValues });
  const values = useWatch({ control: methods.control });
  const prevValues = usePrevious(values);

  useEffect(() => {
    // Override values
    const values = methods.getValues();

    if (values === prevValues) return;

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    if (Object.keys(values).every(key => isSameValue((values as any)[key], (prevValues as any)?.[key]))) return;

    onChange(values as T);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [values, prevValues, onChange, methods.getValues]);

  useImperativeHandle(formHandle(ref), () => ({
    setValue: methods.setValue,
  }), [methods]);

  return (
    <FormProvider<T> {...methods}>
      <form onSubmit={methods.handleSubmit(onSubmit)} {...attributes}>
        {children}
      </form>
    </FormProvider>
  );
}

/**
 * {@link Form} with a ref: the ref receives a {@link FormRef} to set field values from outside.
 *
 * @example
 * ```tsx
 * const form = useRef<FormRef>(null);
 *
 * <FormForwarded ref={form} onSubmit={save}>…</FormForwarded>
 *
 * form.current?.setValue('email', 'ada@example.com');
 * ```
 *
 * @template T - The form's value: an object with a key per field name
 */
// `forwardRef` drops the type parameter of the component it wraps: the cast gives it back
export const FormForwarded = forwardRef(Form) as <T extends {}>(props: PropsWithoutRef<PropsWithChildren<FormProps<T>>> & RefAttributes<FormRef>) => ReactElement | null;
