import { docsRemote } from '@osw/docs';
import '../styles/docs.css';
import Docs from './Docs';

/** Module Federation entry (`osw/messenger/Docs`): mounts the docs into the shell's `<osw-messenger>` */
export const bootstrap = docsRemote(Docs);
