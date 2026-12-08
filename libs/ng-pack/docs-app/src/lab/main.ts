// Entry of the lab page (built by `build/lab` with Angular's builder, outside module federation)
import { bootstrapApplication } from '@angular/platform-browser';
import { LabHost } from '@osw/lab/frame';
import { LAB_CHANNEL } from '../demos';
import { LabApp } from './lab-app';
import { labConfig } from './lab-config';

/**
 * Runs inside a lab frame (`lab/index.html?demo=<name>`), on the remote's own origin, embedded in a
 * docs page. It renders one demo, and tells the page how tall it is.
 */
new LabHost(LAB_CHANNEL);

bootstrapApplication(LabApp, labConfig).catch((error: unknown) => console.error(error));
