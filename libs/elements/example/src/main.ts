import '@telperion/elements/copy';
import '@telperion/elements/date';
import '@telperion/elements/details-set';
import '@telperion/elements/dialog';
import '@telperion/elements/fan';

import { fromEvent, map, tap } from 'rxjs';

const order = document.querySelector<HTMLFormElement>('#order')!;
const review = document.querySelector('tp-dialog')!;
const summary = document.querySelector<HTMLParagraphElement>('#summary')!;
const status = document.querySelector<HTMLOutputElement>('#status')!;

document.querySelector('tp-date')!.value = new Date();

// Submitting the form opens the dialog: `open` is its whole state.
fromEvent(order, 'submit')
	.pipe(
		tap((event) => event.preventDefault()),
		map(() => new FormData(order)),
	)
	.subscribe((data) => {
		summary.textContent = `One T-shirt in ${String(data.get('size')).toUpperCase()}, with "${data.get('print')}" on the back.`;
		review.open = true;
	});

// The dialog closes itself and says which button did it.
const outcomes: Record<string, string> = { confirm: 'Ordered. Thank you!' };

fromEvent<CustomEvent<{ returnValue: string }>>(review, 'tp-dialog-close')
	.pipe(map(({ detail }) => outcomes[detail.returnValue] ?? 'Nothing was ordered.'))
	.subscribe((message) => {
		status.value = message;
	});
