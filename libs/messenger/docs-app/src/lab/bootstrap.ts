import { LabDemos } from '../scenarios';
import { ControlHost } from './control-host';
import { IframeDemoHost } from './iframe-demo-host';
import { WorkerDemo } from './worker-demo';
import './lab.css';

/**
 * Runs inside the lab frame (`lab/index.html?demo=<demo>`), on the remote's own origin, embedded in a
 * docs page. Each frame hosts one demo: `iframe` answers the page's requests itself, `worker`
 * starts a worker and runs the page's requests against it. Either way the page reads the wire
 * events of the frame (and its worker) through the control channel.
 */
const demo = LabDemos.fromUrl(new URL(location.href));

if (demo === 'iframe') new IframeDemoHost();

new ControlHost(demo === 'worker' ? new WorkerDemo() : undefined);

document.documentElement.dataset['demo'] = demo;
(document.getElementById('origin') as HTMLElement).textContent = location.origin;
