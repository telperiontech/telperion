import { HttpErrorResponse } from '@angular/common/http';

import { DescribeHttpErrorPipe } from './describe-http-error.pipe';

describe('DescribeHttpErrorPipe', () => {
  const pipe = new DescribeHttpErrorPipe();
  const error = new HttpErrorResponse({ status: 409, statusText: 'Conflict', error: { code: 'LAST_OWNER', message: 'last owner' } });

  it('describes an error as describeHttpError does', () => {
    expect(pipe.transform(error)).toBe('last owner');
  });

  it('passes its options on', () => {
    expect(pipe.transform(error, { codes: { LAST_OWNER: 'Keep one owner.' } })).toBe('Keep one owner.');
  });
});
