import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { LabHost } from '@osw/lab/frame';
import { Demo, LAB_CHANNEL } from '../demos';
import { LabApp } from './LabApp';
import './lab.css';

/**
 * Runs inside a lab frame (`lab/index.html?demo=<name>`), on the remote's own origin, embedded in a
 * docs page: its IndexedDB, BroadcastChannel and storage quota are the remote's, never the shell's.
 * It renders one demo, and tells the page how tall it is.
 */
new LabHost(LAB_CHANNEL);

createRoot(document.getElementById('root') as HTMLElement).render(
	<StrictMode>
		<LabApp {...Demo.fromUrl(new URL(location.href))} />
	</StrictMode>,
);
