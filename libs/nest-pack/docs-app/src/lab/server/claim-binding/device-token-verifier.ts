import { createClaimBoundVerifier, type JwtAuthGuardRequest } from '@telperion/nest-pack/auth';
import { DemoVerifier, type DemoUser } from '../demo-verifier';

/** A token issued for one device */
export interface DeviceUser extends DemoUser {
	device?: string;
}

/** Tokens pass only with the `X-Device-Id` header of the device they were issued for */
export const DeviceTokenVerifier = createClaimBoundVerifier<DeviceUser, JwtAuthGuardRequest>({
	claim: (payload) => payload.device ?? null,
	expected: (request) => request.headers['x-device-id'] ?? null,
	verifier: DemoVerifier,
});
