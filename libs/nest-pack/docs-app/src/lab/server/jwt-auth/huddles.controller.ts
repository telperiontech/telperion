import { Controller, Get } from '@nestjs/common';
import type { DemoUser } from '../demo-verifier';
import { AuthGuard } from './auth-guard';

/** A protected route: the global guard lets only valid tokens through */
@Controller('huddles')
export class HuddlesController {
	@Get()
	list(@AuthGuard.user() user: DemoUser) {
		return { user: user.sub, huddles: ['Standup', 'Retro'] };
	}
}
