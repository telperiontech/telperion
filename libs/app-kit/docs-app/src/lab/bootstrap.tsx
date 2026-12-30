import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { LabHost } from '@osw/lab/frame';
import { Demo, LAB_CHANNEL } from '../demos';
import { DEMOS } from './demos';
import './lab.css';

/**
 * Runs inside a lab frame (`lab/index.html?demo=<name>`), on the remote's own origin, embedded in a
 * docs page: the localStorage and Web Lock of a demo are the remote's, never the shell's. It renders
 * one demo, and tells the page how tall it is.
 */
new LabHost(LAB_CHANNEL);

const LabDemo = DEMOS[Demo.fromUrl(new URL(location.href))];

createRoot(document.getElementById('root') as HTMLElement).render(
	<StrictMode>
		<LabDemo />
	</StrictMode>,
);
