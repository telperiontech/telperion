import { FieldInfoComponent } from './info.component';

describe('FieldInfoComponent.errorMessageMapper', () => {
  const message = FieldInfoComponent.errorMessageMapper;

  it('words the common validators', () => {
    expect(message('required', true)).toBe('This field is required');
    expect(message('email', true)).toBe('Please enter a valid email address');
    expect(message('minlength', { requiredLength: 3, actualLength: 1 })).toBe('At least 3 characters are required');
    expect(message('maxlength', { requiredLength: 60, actualLength: 61 })).toBe('At most 60 characters are allowed');
    expect(message('pattern', { requiredPattern: '^[a-z]+$', actualValue: 'A' })).toBe('Please match the requested format');
    expect(message('min', { min: 1, actual: 0 })).toBe('Must be at least 1');
    expect(message('max', { max: 9, actual: 10 })).toBe('Must be at most 9');
  });

  it('words length and required errors of a group as choices', () => {
    expect(message('required', true, 'choices')).toBe('Choose at least one');
    expect(message('minlength', { requiredLength: 2, actualLength: 1 }, 'choices')).toBe('Choose at least 2');
    expect(message('maxlength', { requiredLength: 2, actualLength: 3 }, 'choices')).toBe('Choose at most 2');
  });

  it('shows other errors by name and value', () => {
    expect(message('taken', { name: 'x' })).toBe('taken: {"name":"x"}');
  });
});
