import type { DemoCopy } from '../demo-copy';

const valid = { claims: { sub: 'ada' }, ttl: 60 };
const expired = { claims: { sub: 'ada' }, ttl: -60 };

export const JWT_AUTH_COPY: DemoCopy = {
	title: 'A global guard with a public route',
	code: `export const AuthGuard = createJwtAuthGuard<DemoUser>({ verifier: DemoVerifier, publicRoutes: 'optional' });

@Module({
  controllers: [HuddlesController, FeedController],
  providers: [DemoVerifier, { provide: APP_GUARD, useClass: AuthGuard }],
})
export class JwtAuthDemo {}

@Controller('huddles')
export class HuddlesController {
  @Get()
  list(@AuthGuard.user() user: DemoUser) {
    return { user: user.sub, huddles: ['Standup', 'Retro'] };
  }
}

@Controller('feed')
@AuthGuard.public()
export class FeedController {
  @Get()
  feed(@AuthGuard.user() user: DemoUser | undefined) {
    return { user: user?.sub ?? null, posts: ['Release notes', 'Team lunch'] };
  }
}

// DemoVerifier.verify(token): jwtVerify of jose, with the demo's key`,
	cases: [
		{ label: 'No token', request: { method: 'GET', path: 'huddles' } },
		{ label: 'Valid token', detail: 'Bearer token of ada, valid for 1 min', request: { method: 'GET', path: 'huddles', token: valid } },
		{ label: 'Expired token', detail: 'Bearer token of ada, expired 1 min ago', request: { method: 'GET', path: 'huddles', token: expired } },
		{ label: 'Public route, no token', request: { method: 'GET', path: 'feed' } },
		{ label: 'Public route, valid token', detail: 'Bearer token of ada, valid for 1 min', request: { method: 'GET', path: 'feed', token: valid } },
		{ label: 'Public route, expired token', detail: 'Bearer token of ada, expired 1 min ago', request: { method: 'GET', path: 'feed', token: expired } },
	],
};
