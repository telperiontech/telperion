import { Module } from '@nestjs/common';
import { ExportsController } from './exports.controller';
import { LAB_CONFIG, labConfig } from './lab-config';
import { MetricsController } from './metrics.controller';

/** The bearer-token guide's app: a route behind a configured token, and one whose token is unset */
@Module({
	controllers: [MetricsController, ExportsController],
	providers: [{ provide: LAB_CONFIG, useValue: labConfig }],
})
export class BearerTokenDemo {}
