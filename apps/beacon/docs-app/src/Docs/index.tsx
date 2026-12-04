// First: the remote's public path, before any module builds a URL from it
import './public-path';
import { docsRemote } from '@osw/docs';
import '../styles/docs.css';
import Docs from './Docs';

/** Module Federation entry (`osw/beacon/Docs`): mounts the docs into the shell's `<osw-beacon>` */
export const bootstrap = docsRemote(Docs);
