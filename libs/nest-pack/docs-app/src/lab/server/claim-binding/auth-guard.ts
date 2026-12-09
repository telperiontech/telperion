import { createJwtAuthGuard } from '@telperion/nest-pack/auth';
import { DeviceTokenVerifier, type DeviceUser } from './device-token-verifier';

/** The JWT guard, verifying through the claim-bound verifier */
export const AuthGuard = createJwtAuthGuard<DeviceUser>({ verifier: DeviceTokenVerifier });
