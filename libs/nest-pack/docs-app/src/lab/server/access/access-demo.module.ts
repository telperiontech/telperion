import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { DemoVerifier } from '../demo-verifier';
import { AuthGuard } from './auth-guard';
import { ProjectMembers } from './project-members';
import { ProjectsController } from './projects.controller';

/** The access guide's app: a JWT guard for the caller, an access guard for the project */
@Module({
	controllers: [ProjectsController],
	providers: [DemoVerifier, ProjectMembers, { provide: APP_GUARD, useClass: AuthGuard }],
})
export class AccessDemo {}
