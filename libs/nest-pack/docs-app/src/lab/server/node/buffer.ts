/**
 * The global `Buffer` on a fetch runtime without Node built-ins: `ValidationPipe` lists it among the
 * types it does not validate (a reference that throws without it), and class-transformer compares
 * values with it. Nothing in the lab creates one.
 */
export class Buffer extends Uint8Array {}
