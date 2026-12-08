import { docsRemote } from '@osw/docs';
import '../styles/docs.css';
import Docs from './Docs';

/** Module Federation entry (`osw/ng-pack/Docs`): mounts the docs into the shell's `<osw-ng-pack>` */
export const bootstrap = docsRemote(Docs);
