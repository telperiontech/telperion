import { describe, expect, it } from 'vitest';

import { IndexedDbQuotaExceededError } from './errors';
import { IdbEvents } from './idb-events';

describe('IdbEvents.error', () => {
  it('reports a full quota as IndexedDbQuotaExceededError, keeping the browser error as its cause', () => {
    const quota = new DOMException('full', 'QuotaExceededError');
    const error = IdbEvents.error(quota);

    expect(error).toBeInstanceOf(IndexedDbQuotaExceededError);
    expect((error as Error).cause).toBe(quota);
  });

  it('leaves other errors as they are', () => {
    const constraint = new DOMException('taken', 'ConstraintError');

    expect(IdbEvents.error(constraint)).toBe(constraint);
    expect(IdbEvents.error(null)).toBeNull();
  });
});
