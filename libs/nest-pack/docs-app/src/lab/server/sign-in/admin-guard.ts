import { HttpException, HttpStatus } from '@nestjs/common';
import { createSignInGuard, type SignInGuardRequest } from '@telperion/nest-pack/auth';
import { type LabSession, LabSessions } from './lab-sessions';

/** In the lab an `x-session` header stands in for the session cookie: a page can't set `Cookie` on fetch */
type LabRequest = SignInGuardRequest & { headers: { 'x-session'?: string } };

/** Admins only: a sign-in younger than 15 minutes, a verified address in the allow-list, and `x-admin` on writes */
export const AdminGuard = createSignInGuard<LabSession, LabRequest, [LabSessions]>({
	inject: [LabSessions],
	resolve: ({ headers }, sessions) => [sessions.find(headers['x-session'])].map((session) => session && { principal: session, authTime: session.authTime })[0],
	maxAge: LabSessions.MAX_AGE,
	allows: ({ account }, _request, sessions) => account.emailVerified && sessions.admins.has(account.email),
	header: 'x-admin',
	unauthorized: () => new HttpException({ code: 'sign_in_required' }, HttpStatus.UNAUTHORIZED),
	forbidden: () => new HttpException({ code: 'not_admin' }, HttpStatus.FORBIDDEN),
});
