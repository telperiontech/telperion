import type { MfeBootstrap } from '@telperion/mfe';
import { map, timer } from 'rxjs';
import type { ShellContext } from '../shell-context';

/** A remote without a framework: one element that follows a timer */
export const bootstrap: MfeBootstrap<ShellContext> = (host, { basePath, setTitle, context }) => {
	const article = document.createElement('article');
	const time = document.createElement('p');

	article.innerHTML = `<h4>Clock</h4><p>Plain DOM and RxJS at <code>${basePath}</code>.</p><p>A plain link: <a href="/calendar/day/7">day 7 of the calendar</a></p>`;
	setTitle('Clock');
	article.append(time);
	host.append(article);

	const ticking = timer(0, 1000)
		.pipe(map(() => new Date().toLocaleTimeString('en')))
		.subscribe((now) => (time.textContent = now));

	return () => {
		ticking.unsubscribe();
		context.log('clock: timer stopped');
	};
};
