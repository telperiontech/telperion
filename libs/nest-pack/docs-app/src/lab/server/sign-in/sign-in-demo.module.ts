import { Module } from '@nestjs/common';
import { LabSessions } from './lab-sessions';
import { PeopleController } from './people.controller';

/** The sign-in guide's app: an admin API behind a recent sign-in, an allow-list and a CSRF header */
@Module({
	controllers: [PeopleController],
	providers: [LabSessions],
})
export class SignInDemo {}
