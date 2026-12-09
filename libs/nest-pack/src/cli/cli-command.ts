import type { INestApplicationContext } from '@nestjs/common';

/** A command of a service CLI ({@link runServiceCli}): runs against the service's application context and answers the text to print */
export type CliCommand = (app: INestApplicationContext, args: readonly string[]) => Promise<string>;
