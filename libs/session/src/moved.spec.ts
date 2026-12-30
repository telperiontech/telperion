import { createSession as movedCreateSession, SessionMissing as MovedSessionMissing } from '@telperion/app-kit/session';
import { sessionFetch as movedSessionFetch } from '@telperion/app-kit/session/http';
import { createSession, SessionMissing } from '@telperion/session';
import { sessionFetch } from '@telperion/session/http';

describe('@telperion/session', () => {
  it('is @telperion/app-kit/session under its old name', () => {
    expect(createSession).toBe(movedCreateSession);
    expect(SessionMissing).toBe(MovedSessionMissing);
    expect(sessionFetch).toBe(movedSessionFetch);
  });
});
