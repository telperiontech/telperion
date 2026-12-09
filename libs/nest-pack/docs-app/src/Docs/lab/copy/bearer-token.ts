import type { DemoCopy } from '../demo-copy';

const authorization = (value: string) => ({ authorization: value });

export const BEARER_TOKEN_COPY: DemoCopy = {
	title: 'A fixed token for one route',
	code: `// In the lab, a config provider stands in for ConfigService
export const MetricsTokenGuard = createBearerTokenGuard({
  inject: [ConfigService],
  token: (config: ConfigService) => config.get<string>('METRICS_TOKEN'), // 'lab-metrics-token'
});

export const ExportsTokenGuard = createBearerTokenGuard({
  inject: [ConfigService],
  token: (config: ConfigService) => config.get<string>('EXPORTS_TOKEN'), // not configured
});

@Controller('metrics')
@UseGuards(MetricsTokenGuard)
export class MetricsController {
  @Get()
  metrics() {
    return { requests: 42, uptime: '3h' };
  }
}

@Controller('exports')
@UseGuards(ExportsTokenGuard)
export class ExportsController {
  @Get()
  exports() {
    return { files: ['users.csv'] };
  }
}`,
	cases: [
		{
			label: 'The right token',
			detail: 'Authorization: Bearer lab-metrics-token',
			request: { method: 'GET', path: 'metrics', headers: authorization('Bearer lab-metrics-token') },
		},
		{
			label: 'Scheme in another case',
			detail: 'Authorization: bearer lab-metrics-token',
			request: { method: 'GET', path: 'metrics', headers: authorization('bearer lab-metrics-token') },
		},
		{
			label: 'A wrong token',
			detail: 'Authorization: Bearer lab-metrics-tokem',
			request: { method: 'GET', path: 'metrics', headers: authorization('Bearer lab-metrics-tokem') },
		},
		{
			label: 'Another scheme',
			detail: 'Authorization: Basic lab-metrics-token',
			request: { method: 'GET', path: 'metrics', headers: authorization('Basic lab-metrics-token') },
		},
		{ label: 'No header', detail: 'no Authorization', request: { method: 'GET', path: 'metrics' } },
		{
			label: 'Token not configured',
			detail: 'any token, on the route whose guard has none',
			request: { method: 'GET', path: 'exports', headers: authorization('Bearer lab-metrics-token') },
		},
	],
};
