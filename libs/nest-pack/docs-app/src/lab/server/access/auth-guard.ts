import { createJwtAuthGuard } from '@telperion/nest-pack/auth';
import { DemoVerifier, type DemoUser } from '../demo-verifier';

/** Who the caller is: a JWT guard on every route, ahead of the access guard */
export const AuthGuard = createJwtAuthGuard<DemoUser>({ verifier: DemoVerifier });
