import { act, fireEvent, render } from '@testing-library/react';
import type { ComponentProps } from 'react';

import Field from './Field';
import Form from './Form';

type FieldProps = ComponentProps<typeof Field>;

describe('Field', () => {
  const submits = async (props: Pick<FieldProps, 'rules' | 'required'>, value: string) => {
    const onSubmit = jest.fn();
    const { container, unmount } = render(
      <Form onSubmit={onSubmit} defaultValues={{ field: value }}>
        <Field name="field" {...props} render={({ field }) => <input name={field.name} defaultValue={value} />} />
      </Form>
    );

    await act(async () => void fireEvent.submit(container.querySelector('form')!));
    unmount();

    return onSubmit.mock.calls.length === 1;
  };

  it.each<[string, Pick<FieldProps, 'rules' | 'required'>, string, string]>([
    ['a rule by name', { rules: 'email' }, 'ada', 'ada@example.com'],
    ['a list of names', { rules: ['required', 'email'] }, '', 'ada@example.com'],
    ['the `required` shorthand', { required: true }, '', 'a'],
    ['`react-hook-form` rules', { rules: { minLength: 3 } }, 'ab', 'abc'],
    ['`react-hook-form` rules and the `required` shorthand', { rules: { minLength: 3 }, required: true }, 'ab', 'abc'],
    ['`react-hook-form` rules that extend named ones', { rules: { minLength: 3, extend: ['required'] } }, 'ab', 'abc'],
    ['a named rule next to a `validate` function', { rules: { validate: value => value !== 'root@example.com', extend: ['email'] } }, 'root@example.com', 'ada@example.com'],
  ])('validates with %s', async (_, props, invalid, valid) => {
    expect(await submits(props, invalid)).toBe(false);
    expect(await submits(props, valid)).toBe(true);
  });
});
