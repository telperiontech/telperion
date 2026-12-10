import { Controller, Delete, Get, Param, UseGuards } from '@nestjs/common';
import { AdminGuard } from './admin-guard';
import type { LabSession } from './lab-sessions';

/** An admin panel's API: who is signed in, and removing an account */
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
}
