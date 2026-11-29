import type { Meta, StoryObj } from '@storybook/angular';
import { moduleMetadata } from '@storybook/angular';

import { CheckGroupComponent } from './check-group.component';
import { FieldModule } from './field.module';

const meta: Meta<CheckGroupComponent> = {
  title: 'Form/CheckGroup',
  component: CheckGroupComponent,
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
    label: 'Deploy',
    hint: 'Once the version is published',
  },
};

export default meta;
type Story = StoryObj<CheckGroupComponent>;

export const Default: Story = {
  render: (args) => ({
    props: args,
    template: `
      <tui-check-group [label]="label" [hint]="hint" ngModelGroup="deploy" class="text-sm">
        <tui-check-field label="staging"><input type="checkbox" name="staging" ngModel /></tui-check-field>
        <tui-check-field label="production"><input type="checkbox" name="production" ngModel /></tui-check-field>
      </tui-check-group>
    `,
  }),
};

export const NextToFields: Story = {
  render: (args) => ({
    props: args,
    template: `
      <div class="flex flex-wrap items-start gap-10 text-sm">
        <tui-choice-field label="Bump">
          <label><input type="radio" name="bump" value="patch" ngModel required />patch</label>
          <label><input type="radio" name="bump" value="minor" ngModel required />minor</label>
          <label><input type="radio" name="bump" value="major" ngModel required />major</label>
        </tui-choice-field>
        <tui-check-group label="Release notes">
          <tui-check-field label="Review them before it starts"><input type="checkbox" name="notes" ngModel /></tui-check-field>
        </tui-check-group>
        <tui-check-group [label]="label" [hint]="hint" ngModelGroup="deploy">
          <tui-check-field label="staging"><input type="checkbox" name="staging" ngModel /></tui-check-field>
          <tui-check-field label="production"><input type="checkbox" name="production" ngModel /></tui-check-field>
        </tui-check-group>
      </div>
    `,
  }),
};
