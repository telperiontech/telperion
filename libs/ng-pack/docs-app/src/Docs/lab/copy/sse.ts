import type { DemoCopy } from '../demo-copy';

export const SSE_COPY: DemoCopy = {
	title: 'A stream that resumes',
	code: `providers: [provideSseClient()],

// open, event and reconnecting messages, folded into what the template shows
readonly state = toSignal(inject(SseClient).connect('api/ticks').pipe(scan(Ticker.reduce, initial)), { initialValue: initial });

@if (shown()) { <lab-ticker /> } <!-- hiding it unsubscribes, which closes the stream -->`,
};
