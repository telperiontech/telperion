// The lab's worker: the host end of the worker demo, and the stream of its wire events
import { WorkerDemoHost } from './worker-demo-host';
import { WorkerWireHost } from './worker-wire-host';

new WorkerDemoHost();
new WorkerWireHost();
