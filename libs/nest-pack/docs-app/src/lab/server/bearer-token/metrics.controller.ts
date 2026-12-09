import { Controller, Get, UseGuards } from '@nestjs/common';
import { MetricsTokenGuard } from './token-guards';

/** A route for one caller, e.g. a Prometheus scraper, behind a fixed token */
@Controller('metrics')
@UseGuards(MetricsTokenGuard)
export class MetricsController {
	@Get()
	metrics() {
		return { requests: 42, uptime: '3h' };
	}
}
