import { FetchDemoHost, LabStatus } from '@osw/lab/frame';
import { LAB_CHANNEL, type DemoRequest } from '../demos';
import { DemoTokens } from '../demos/demo-tokens';
import { LabServer } from './lab-server';
import './lab.css';

/**
 * Runs inside the lab frame (`lab/index.html`), on the remote's own origin, embedded in a docs
 * page. It registers the Service Worker that runs the demos' Nest apps, and sends the page's requests
 * to them, with the token each asks for signed here.
 */
new FetchDemoHost<DemoRequest>(LAB_CHANNEL, LabServer.ready$, { headers: ({ token }) => DemoTokens.authorization(token) });

LabStatus.show(LabServer.ready$);
