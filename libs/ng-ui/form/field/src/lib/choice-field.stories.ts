import type { Meta, StoryObj } from '@storybook/angular';
import { moduleMetadata } from '@storybook/angular';

import { ChoiceFieldComponent } from './choice-field.component';
import { FieldModule } from './field.module';

const meta: Meta<ChoiceFieldComponent> = {
  title: 'Form/ChoiceField',
  component: ChoiceFieldComponent,
  decorators: [
    moduleMetadata({
      imports: [FieldModule],
    }),
  ],
  tags: ['autodocs'],
  argTypes: {
    label: { control: 'text' },
    hint: { control: 'text' },
  },
  args: {
    label: 'Plan',
    hint: '',
  },
};

export default meta;
type Story = StoryObj<ChoiceFieldComponent>;

export const Default: Story = {
  render: (args) => ({
    props: args,
    template: `
      <tui-choice-field [label]="label" [hint]="hint">
        <label><input type="radio" name="plan" value="free" ngModel />Free</label>
        <label><input type="radio" name="plan" value="pro" ngModel />Pro</label>
        <label><input type="radio" name="plan" value="enterprise" ngModel />Enterprise</label>
      </tui-choice-field>
    `,
  }),
};

export const Required: Story = {
  args: {
    label: 'Bump',
    hint: 'Submit without a pick to see the error.',
  },
  render: (args) => ({
    props: args,
    template: `
      <form (tngValidSubmit)="0" class="flex flex-col gap-2 items-start">
        <tui-choice-field [label]="label" [hint]="hint">
          <label><input type="radio" name="bump" value="patch" ngModel required />patch</label>
          <label><input type="radio" name="bump" value="minor" ngModel required />minor</label>
          <label class="has-checked:bg-danger"><input type="radio" name="bump" value="major" ngModel required />major</label>
        </tui-choice-field>
        <button type="submit">Submit</button>
      </form>
    `,
  }),
};

export const InitialValue: Story = {
  args: {
    label: 'Channel',
  },
  render: (args) => ({
    props: args,
    template: `
      <tui-choice-field [label]="label" [hint]="hint">
        <label><input type="radio" name="channel" value="latest" [ngModel]="'latest'" />latest</label>
        <label><input type="radio" name="channel" value="next" [ngModel]="'latest'" />next</label>
        <label><input type="radio" name="channel" value="canary" [ngModel]="'latest'" disabled />canary</label>
      </tui-choice-field>
    `,
  }),
};
