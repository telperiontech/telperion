import { docsRemote } from '@osw/docs';
import '../styles/docs.css';
import Docs from './Docs';

/** Module Federation entry (`osw/react-utils/Docs`): mounts the docs into the shell's `<osw-react-utils>` */
export const bootstrap = docsRemote(Docs);
