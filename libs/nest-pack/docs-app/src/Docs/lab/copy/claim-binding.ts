import type { DemoCopy } from '../demo-copy';

const laptopToken = { claims: { sub: 'ada', device: 'laptop' }, ttl: 60 };

export const CLAIM_BINDING_COPY: DemoCopy = {
	title: 'A token bound to its device',
	code: `export const DeviceTokenVerifier = createClaimBoundVerifier<DeviceUser>({
  claim: payload => payload.device ?? null,
  expected: request => request.headers['x-device-id'] ?? null,
  verifier: DemoVerifier, // jwtVerify of jose, with the demo's key
});

export const AuthGuard = createJwtAuthGuard<DeviceUser>({ verifier: DeviceTokenVerifier });

@Module({
  controllers: [NotesController],
  providers: [DemoVerifier, DeviceTokenVerifier, { provide: APP_GUARD, useClass: AuthGuard }],
})
export class ClaimBindingDemo {}

@Controller('notes')
export class NotesController {
  @Get()
  list(@AuthGuard.user() user: DeviceUser) {
    return { user: user.sub, device: user.device, notes: ['Groceries', 'Ideas'] };
  }
}`,
	cases: [
		{
			label: 'Its own device',
			detail: "token of ada issued for device 'laptop', X-Device-Id: laptop",
			request: { method: 'GET', path: 'notes', token: laptopToken, headers: { 'x-device-id': 'laptop' } },
		},
		{
			label: 'Another device',
			detail: "the same token, X-Device-Id: phone",
			request: { method: 'GET', path: 'notes', token: laptopToken, headers: { 'x-device-id': 'phone' } },
		},
		{ label: 'No device header', detail: 'the same token, no X-Device-Id', request: { method: 'GET', path: 'notes', token: laptopToken } },
	],
};
