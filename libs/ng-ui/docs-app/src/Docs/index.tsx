import { docsRemote } from '@osw/docs';
import '../styles/docs.css';
import Docs from './Docs';

/** Module Federation entry (`osw/ng-ui/Docs`): mounts the docs into the shell's `<osw-ng-ui>` */
export const bootstrap = docsRemote(Docs);
