import { Controller, Get } from '@nestjs/common';
import type { DemoUser } from '../demo-verifier';
import { AuthGuard } from './auth-guard';

/** A public route: with `publicRoutes: 'optional'` it knows the caller when the token is valid */
@Controller('feed')
@AuthGuard.public()
export class FeedController {
	@Get()
	feed(@AuthGuard.user() user: DemoUser | undefined) {
		return { user: user?.sub ?? null, posts: ['Release notes', 'Team lunch'] };
	}
}
