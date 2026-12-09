import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { DemoVerifier } from '../demo-verifier';
import { AuthGuard } from './auth-guard';
import { FeedController } from './feed.controller';
import { HuddlesController } from './huddles.controller';

/** The jwt-auth guide's app: a global JWT guard, a protected and a public route */
@Module({
	controllers: [HuddlesController, FeedController],
	providers: [DemoVerifier, { provide: APP_GUARD, useClass: AuthGuard }],
})
export class JwtAuthDemo {}
