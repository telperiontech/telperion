#!/usr/bin/env node
/**
 * `tp-paintlet copy <dir>`: copies the worklet modules of @telperion/paintlet
 * into `<dir>`, so a page with a strict Content-Security-Policy can serve them
 * from its own origin. Node built-ins only.
 */
import { parseArgs } from 'node:util';
import { copyWorklets } from './copy-worklets.mjs';

const USAGE = `Usage: tp-paintlet copy <dir>

  Copies the worklet modules of @telperion/paintlet (worklets/*.js) into <dir>,
  creating it if missing and overwriting files of the same name. Other files
  in <dir> are left alone.`;

/** Each command, by name, with the number of arguments it takes. */
const COMMANDS = {
  copy: {
    arity: 1,
    run: async dir => console.log(`[tp-paintlet] copied ${(await copyWorklets(dir)).join(', ')} to ${dir}`),
  },
};

await Promise.resolve()
  .then(() => parseArgs({ allowPositionals: true }).positionals)
  .catch(error => Promise.reject(new Error(`${error.message}\n\n${USAGE}`)))
  .then(([name, ...args]) => {
    const command = Object.hasOwn(COMMANDS, name ?? '') ? COMMANDS[name] : undefined;

    if (command?.arity !== args.length) throw new Error(USAGE);

    return command.run(...args);
  })
  .catch(error => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
