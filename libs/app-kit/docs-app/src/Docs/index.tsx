import { docsRemote } from '@osw/docs';
import '../styles/docs.css';
import Docs from './Docs';

/** Module Federation entry (`osw/app-kit/Docs`): mounts the docs into the shell's `<osw-app-kit>` */
export const bootstrap = docsRemote(Docs);
