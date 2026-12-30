import type { Message, Notice } from '@telperion/app-kit/notices';

interface NoticeRowProps {
	notice: Notice<Message>;
	onClose: () => void;
}

/** One notice: its text, its action, and a bar for the time it has left */
export function NoticeRow({ notice: { id, content: { kind, text, action }, time }, onClose }: NoticeRowProps) {
	return (
		<li data-notice={id} className={`lab-notice lab-notice-${kind}`}>
			<span>{text}</span>
			{action && (
				<button type="button" className="lab-button lab-button-quiet" onClick={() => { action.run(); onClose(); }}>{action.label}</button>
			)}
			<button type="button" className="lab-button lab-button-quiet" aria-label={`Close: ${text}`} onClick={onClose}>×</button>
			{Number.isFinite(time.total) && (
				<span
					key={time.round}
					className="lab-notice-bar"
					style={{ animationDuration: `${time.total}ms`, animationPlayState: time.endsAt === null ? 'paused' : 'running' }}
				/>
			)}
		</li>
	);
}
