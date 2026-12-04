import { docsRemote } from '@osw/docs';
import '../styles/docs.css';
import Docs from './Docs';

/** Module Federation entry (`osw/sse/Docs`): mounts the docs into the shell's `<osw-sse>` */
export const bootstrap = docsRemote(Docs);
