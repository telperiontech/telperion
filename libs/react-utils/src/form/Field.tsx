import { Controller, ControllerProps, useForm, useFormContext } from "react-hook-form";
import { useUniqueId } from "@telperion/react-utils/hooks/unique-id.hook";

type Rules = ControllerProps['rules'];
/** Rules a {@link Field} can name instead of writing them: an email address check, and `required` */
type PredefinedRules = 'email' | 'required';

/**
 * The props of {@link Field}.
 *
 * @template T - The field's value
 */
interface FieldProps<T = unknown> {
  /** The key of the field's value in the form's value; a unique name when left out */
  name?: string;
  /** The field's initial value, when the form's `defaultValues` has none */
  defaultValue?: T;
  /** Renders the control, as `react-hook-form`'s `Controller` does: spread `field` onto an input */
  render: ControllerProps["render"];
  /**
   * Validation: a predefined rule, a list of them, or `react-hook-form` rules that `extend` predefined ones
   */
  rules?: PredefinedRules | PredefinedRules[] | (Rules & { extend?: PredefinedRules[] });
  /** Shorthand for the `required` rule */
  required?: boolean;
}

/**
 * A field of the surrounding {@link Form}: registers a control in its `react-hook-form` context, with
 * validation rules by name (`'email'`, `'required'`) or as `react-hook-form` rules.
 *
 * @example
 * ```tsx
 * <Field
 *   name="email"
 *   rules="email"
 *   required
 *   render={({ field, fieldState }) => (
 *     <label>
 *       Email <input {...field} />
 *       {fieldState.error?.message}
 *     </label>
 *   )}
 * />
 * ```
 *
 * @template T - The field's value
 */
export default function Field<T = unknown>({ name, render, rules, required, defaultValue }: FieldProps<T>) {
  const { control } = useFormContext();
  const { control: defaultControl } = useForm();
  const uniqueName = useUniqueId('field-');
  let parsedRules: Rules = {};

  if (required) {
    parsedRules.required = true;
  }

  if (typeof rules === 'string') {
    parsedRules = applyRule(rules, parsedRules);
  } else if (Array.isArray(rules)) {
    parsedRules = rules.reduce((acc, rule) => applyRule(rule, acc)!, parsedRules);
  } else if (rules) {
    const { extend = [], ...own } = rules;

    parsedRules = extend.reduce((acc, rule) => applyRule(rule, acc)!, { ...own, ...parsedRules });
  }

  return <Controller
    name={name ?? uniqueName}
    control={control ?? defaultControl}
    rules={parsedRules}
    render={render}
    defaultValue={defaultValue}
  />;
}

function applyRule(type: PredefinedRules, rules: Rules): Rules {
  switch (type) {
    case 'email':
      return {
        ...rules,
        validate: {
          ...(typeof rules?.validate === 'function' ? { validate: rules.validate } : rules?.validate),
          email: (value) => /^\S+@\S+\.\S+$/.test(value) || 'Invalid email address',
        },
      };
    case 'required':
      return {
        ...rules,
        required: true
      };
  }
}
