import { Body, Controller, Post } from '@nestjs/common';
import { CreateProjectDto } from './create-project.dto';

/** Validated input: `ValidationPipe` answers 400 before the handler runs */
@Controller('projects')
export class ProjectsController {
	@Post()
	create(@Body() { name }: CreateProjectDto) {
		return { name };
	}
}
