import type { DemoCopy } from '../demo-copy';

/** The headers of a request with a session (standing in for the cookie), and `x-admin` when given */
const as = (session: string, admin = false) => ({ 'x-session': session, ...(admin ? { 'x-admin': '1' } : {}) });

export const SIGN_IN_COPY: DemoCopy = {
	title: 'An admin API behind a recent sign-in',
	code: `// In the lab an x-session header stands in for the session cookie, and LabSessions
// for the app's session store, account lookup and config
export const AdminGuard = createSignInGuard({
  inject: [LabSessions],
  resolve: ({ headers }, sessions: LabSessions) => {
    const session = sessions.find(headers['x-session']);
    return session && { principal: session, authTime: session.authTime };
  },
  maxAge: 15 * 60 * 1000,
  allows: ({ account }, _request, sessions: LabSessions) =>
    account.emailVerified && sessions.admins.has(account.email), // ada@ and bob@example.com
  header: 'x-admin',
  unauthorized: () => new HttpException({ code: 'sign_in_required' }, HttpStatus.UNAUTHORIZED),
  forbidden: () => new HttpException({ code: 'not_admin' }, HttpStatus.FORBIDDEN),
});

@Controller('admin')
@UseGuards(AdminGuard)
export class PeopleController {
  @Get('me')
  me(@AdminGuard.principal() { account, authTime }: LabSession) {
    return { email: account.email, signedInAt: authTime.toISOString() };
  }

  @Delete('people/:id')
  remove(@AdminGuard.principal() { account }: LabSession, @Param('id') id: string) {
    return { removed: id, by: account.email };
  }
}`,
	cases: [
		{ label: 'An admin, signed in 2 minutes ago', detail: 'x-session: ada-fresh', request: { method: 'GET', path: 'admin/me', headers: as('ada-fresh') } },
		{
			label: 'A write with the header',
			detail: 'DELETE, x-session: ada-fresh, x-admin: 1',
			request: { method: 'DELETE', path: 'admin/people/42', headers: as('ada-fresh', true) },
		},
		{
			label: 'A write without the header',
			detail: 'DELETE, x-session: ada-fresh, as a cross-site form would send it',
			request: { method: 'DELETE', path: 'admin/people/42', headers: as('ada-fresh') },
		},
		{ label: 'Signed in 40 minutes ago', detail: 'x-session: ada-stale', request: { method: 'GET', path: 'admin/me', headers: as('ada-stale') } },
		{ label: 'Not in the allow-list', detail: 'x-session: eve-fresh', request: { method: 'GET', path: 'admin/me', headers: as('eve-fresh') } },
		{
			label: 'In the list, address not verified',
			detail: 'x-session: bob-unverified',
			request: { method: 'GET', path: 'admin/me', headers: as('bob-unverified') },
		},
		{ label: 'No session', detail: 'no x-session', request: { method: 'GET', path: 'admin/me' } },
	],
};
