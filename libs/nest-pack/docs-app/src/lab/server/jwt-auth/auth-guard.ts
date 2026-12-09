import { createJwtAuthGuard } from '@telperion/nest-pack/auth';
import type { DemoUser } from '../demo-verifier';
import { DemoVerifier } from '../demo-verifier';

/** The guide's guard, unchanged: every route needs a valid token; public routes read one if it is there */
export const AuthGuard = createJwtAuthGuard<DemoUser>({ verifier: DemoVerifier, publicRoutes: 'optional' });
