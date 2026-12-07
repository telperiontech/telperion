## Form and Field

`Form` renders a `<form>` with a `react-hook-form` context. Each `Field` registers one control in it and renders it with a `render` function, as `react-hook-form`'s `Controller` does: spread `field` onto the input, read `fieldState` for its error.

```tsx
import { FormForwarded } from '@telperion/react-utils/form/Form';
import Field from '@telperion/react-utils/form/Field';

<FormForwarded defaultValues={{ email: '' }} onSubmit={(value) => save(value)}>
  <Field
    name="email"
    rules={{ extend: ['required', 'email'] }}
    render={({ field, fieldState }) => (
      <label>
        Email <input {...field} />
        {fieldState.error?.message}
      </label>
    )}
  />
  <button>Save</button>
</FormForwarded>
```

The form validates on every change. `onSubmit` is called with the form's value only when every field is valid; `onChange` with every change of the value.

## Rules by name

`rules` takes a predefined rule, a list of them, or `react-hook-form` rules that `extend` predefined ones. `required` on its own is a shorthand for the `required` rule.

| `rules` | Means |
| --- | --- |
| `'required'` | A value is required |
| `'email'` | The value must look like an email address |
| `['required', 'email']` | Both |
| `{ minLength: 3, extend: ['required'] }` | `react-hook-form` rules, plus the named ones |

<!-- demo: form -->

## Setting values from outside

`FormForwarded` takes a ref, which receives a `FormRef`. Its `setValue(name, value)` changes a field's value, and `onChange` reports the new form value. The field is validated again on its next change, or on submit.

```tsx
const form = useRef<FormRef>(null);

<FormForwarded ref={form}>…</FormForwarded>

form.current?.setValue('email', 'ada@example.com');
```

`Form` without the ref works the same way; use it when nothing outside sets values.
