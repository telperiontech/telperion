import { Module, ValidationPipe } from '@nestjs/common';
import { APP_PIPE } from '@nestjs/core';
import { ProjectsController } from './projects.controller';
import { UsersController } from './users.controller';

/** The DTO guide's app: `ValidationPipe({ transform: true })` for every route, as `app.useGlobalPipes` would set it */
@Module({
	controllers: [ProjectsController, UsersController],
	providers: [{ provide: APP_PIPE, useValue: new ValidationPipe({ transform: true }) }],
})
export class DtosDemo {}
