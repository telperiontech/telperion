import { Controller, Get } from '@nestjs/common';
import { AuthGuard } from './auth-guard';
import type { DeviceUser } from './device-token-verifier';

/** A protected route: reached only with a token of the requesting device */
@Controller('notes')
export class NotesController {
	@Get()
	list(@AuthGuard.user() user: DeviceUser) {
		return { user: user.sub, device: user.device, notes: ['Groceries', 'Ideas'] };
	}
}
