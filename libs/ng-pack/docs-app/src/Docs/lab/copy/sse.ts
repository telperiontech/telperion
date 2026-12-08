import type { DemoCopy } from '../demo-copy';

export const SSE_COPY: DemoCopy = {
	title: 'A stream that resumes',
	code: `providers: [provideSseClient()],

// the connection's status and the latest six events, folded from the stream
readonly state = sseStateSignal('api/ticks', { keep: 6 });

<code>{{ state().status.type }}</code>
@for (tick of state().events; track tick.id) { <li>#{{ tick.id }} {{ tick.data }}</li> }

@if (shown()) { <lab-ticker /> } <!-- hiding it destroys the ticker, which closes the stream -->`,
};
