import type { ReactNode } from 'react';
import { GuideArticle, type ApiGuide } from '@osw/api';
import { LiveDemo } from '../lab';
import { GUIDE_CATALOG, type GuideId } from './catalog';
import access from './content/access.md';
import apiKeys from './content/api-keys.md';
import bearerToken from './content/bearer-token.md';
import claimBinding from './content/claim-binding.md';
import dockerRegistry from './content/docker-registry.md';
import dtos from './content/dtos.md';
import health from './content/health.md';
import host from './content/host.md';
import jwtAuth from './content/jwt-auth.md';
import licenseGate from './content/license-gate.md';
import mavenRegistry from './content/maven-registry.md';
import npmRegistry from './content/npm-registry.md';
import oidcSignIn from './content/oidc-sign-in.md';
import relay from './content/relay.md';
import serviceBootstrap from './content/service-bootstrap.md';
import serviceCli from './content/service-cli.md';
import signIn from './content/sign-in.md';
import signingKeys from './content/signing-keys.md';
import spa from './content/spa.md';
import swiftRegistry from './content/swift-registry.md';
import vite from './content/vite.md';
import webhooks from './content/webhooks.md';

/** Each guide's markdown, and the live demos its `<!-- demo: <name> -->` markers place */
const CONTENT: Record<GuideId, { source: string; demos: Record<string, ReactNode> }> = {
	'jwt-auth': { source: jwtAuth, demos: { 'jwt-auth': <LiveDemo demo="jwt-auth" /> } },
	'bearer-token': { source: bearerToken, demos: { 'bearer-token': <LiveDemo demo="bearer-token" /> } },
	'sign-in': { source: signIn, demos: {} },
	'api-keys': { source: apiKeys, demos: {} },
	'oidc-sign-in': { source: oidcSignIn, demos: {} },
	'claim-binding': { source: claimBinding, demos: { 'claim-binding': <LiveDemo demo="claim-binding" /> } },
	access: { source: access, demos: { access: <LiveDemo demo="access" /> } },
	host: { source: host, demos: {} },
	'signing-keys': { source: signingKeys, demos: {} },
	relay: { source: relay, demos: {} },
	webhooks: { source: webhooks, demos: {} },
	'service-bootstrap': { source: serviceBootstrap, demos: {} },
	health: { source: health, demos: {} },
	spa: { source: spa, demos: {} },
	'npm-registry': { source: npmRegistry, demos: {} },
	'maven-registry': { source: mavenRegistry, demos: {} },
	'swift-registry': { source: swiftRegistry, demos: {} },
	'docker-registry': { source: dockerRegistry, demos: {} },
	'service-cli': { source: serviceCli, demos: {} },
	vite: { source: vite, demos: {} },
	'license-gate': { source: licenseGate, demos: {} },
	dtos: { source: dtos, demos: { dtos: <LiveDemo demo="dtos" /> } },
};

/** The guide pages for `createApiDocs`, from the catalog and their markdown */
export const guides: readonly ApiGuide[] = GUIDE_CATALOG.map(({ id, title, summary }) => ({
	id,
	title,
	summary,
	page: () => <GuideArticle title={title} summary={summary} {...CONTENT[id]} />,
}));

export { GUIDE_CATALOG } from './catalog';
