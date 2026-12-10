import { FetchDemoHost, LabStatus } from '@osw/lab/frame';
import { LAB_CHANNEL } from '../demos';
import { LabServer } from './lab-server';
import './lab.css';

/**
 * Runs inside the lab frame (`lab/index.html`), on the remote's own origin, embedded in a docs
 * page. It registers the Service Worker that runs the demos' apps, and sends the page's requests to them.
 */
new FetchDemoHost(LAB_CHANNEL, LabServer.ready$);

LabStatus.show(LabServer.ready$);
