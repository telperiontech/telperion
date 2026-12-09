import { Injectable } from '@nestjs/common';
import type { JwtAuthGuardVerifier } from '@telperion/nest-pack/auth';
import { DemoTokens } from '../../demos/demo-tokens';

/** The payload of the demos' tokens */
export interface DemoUser {
	sub: string;
}

/** Verifies the demos' tokens with `jose`, so the guards need no `@nestjs/jwt` */
@Injectable()
export class DemoVerifier implements JwtAuthGuardVerifier<DemoUser> {
	verify(token: string): Promise<DemoUser> {
		return DemoTokens.verify<DemoUser>(token);
	}
}
