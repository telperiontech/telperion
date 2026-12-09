import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { DemoVerifier } from '../demo-verifier';
import { AuthGuard } from './auth-guard';
import { DeviceTokenVerifier } from './device-token-verifier';
import { NotesController } from './notes.controller';

/** The claim-binding guide's app: tokens bound to the `X-Device-Id` header */
@Module({
	controllers: [NotesController],
	providers: [DemoVerifier, DeviceTokenVerifier, { provide: APP_GUARD, useClass: AuthGuard }],
})
export class ClaimBindingDemo {}
