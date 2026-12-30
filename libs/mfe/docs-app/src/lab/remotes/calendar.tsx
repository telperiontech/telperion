import type { MfeBootstrap, MfeNavigation } from '@telperion/mfe';
import { useObservable } from '@telperion/react-utils/hooks/observable.hook';
import { createRoot } from 'react-dom/client';
import type { ShellContext } from '../shell-context';

interface CalendarProps {
	basePath: string;
	user: string;
	navigation: MfeNavigation;
}

/** Its page is what the shell's address says, and it asks the shell for another one */
function Calendar({ basePath, user, navigation }: CalendarProps) {
	const url = useObservable(navigation.url$, basePath);
	const day = Number(/\/day\/(\d+)/.exec(url)?.[1] ?? 1);

	return (
		<article>
			<h4>Calendar, day {day}</h4>
			<p>
				A React app below <code>{basePath}</code>, for {user}.
			</p>
			<button type="button" className="lab-button" onClick={() => void navigation.navigate(`${basePath}/day/${day + 1}`)}>
				Next day
			</button>
			<p>
				A plain link to another remote: <a href="/clock">clock</a>
			</p>
		</article>
	);
}

/** A remote rendered by React */
export const bootstrap: MfeBootstrap<ShellContext> = (host, { basePath, navigation, setTitle, context }) => {
	const root = createRoot(host);

	setTitle('Calendar');
	root.render(<Calendar basePath={basePath} user={context.user} navigation={navigation} />);

	return () => {
		root.unmount();
		context.log('calendar: unmounted');
	};
};
