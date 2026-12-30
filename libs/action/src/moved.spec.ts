import { ActionDropped, action } from '@telperion/action';
import { action as movedAction, ActionDropped as MovedActionDropped } from '@telperion/app-kit/action';

describe('@telperion/action', () => {
  it('is @telperion/app-kit/action under its old name', () => {
    expect(action).toBe(movedAction);
    expect(ActionDropped).toBe(MovedActionDropped);
  });
});
