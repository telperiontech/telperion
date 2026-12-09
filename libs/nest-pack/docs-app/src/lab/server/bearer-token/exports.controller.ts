import { Controller, Get, UseGuards } from '@nestjs/common';
import { ExportsTokenGuard } from './token-guards';

/** A route whose token is not configured: closed with a 404 */
@Controller('exports')
@UseGuards(ExportsTokenGuard)
export class ExportsController {
	@Get()
	exports() {
		return { files: ['users.csv'] };
	}
}
