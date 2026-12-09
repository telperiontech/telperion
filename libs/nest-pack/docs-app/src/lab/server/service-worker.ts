// Nest reads `design:paramtypes` and its own metadata through the Reflect API
import 'reflect-metadata';
import { LabFetchServer, type LabFetchAppStart } from '@osw/lab/server';
import { NestFetch, type NestFetchModule } from '@telperion/nest-pack/fetch';
import type { DemoName } from '../../demos';
import { JwtAuthDemo } from './jwt-auth/jwt-auth-demo.module';

/** Starts a demo's Nest app with every route under its folder */
const nest =
	(module: NestFetchModule): LabFetchAppStart =>
	(globalPrefix) =>
		NestFetch.create(module, { globalPrefix });

/**
 * The lab's Service Worker: real Nest apps on `@telperion/nest-pack/fetch`, one per demo under
 * `api/<demo>/`, so the guides run nest-pack's guards unchanged on a static site. Each app starts on
 * its demo's first request.
 */
new LabFetchServer({
	'jwt-auth': nest(JwtAuthDemo),
} satisfies Record<DemoName, LabFetchAppStart>).serve();
