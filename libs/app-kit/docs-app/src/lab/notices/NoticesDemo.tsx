import { noticeList } from '@telperion/app-kit/notices/browser';
import { useConstant } from '@telperion/react-utils/hooks/constant.hook';
import { useObservable } from '@telperion/react-utils/hooks/observable.hook';
import { useEffect, useRef } from 'react';
import { NoticeRow } from './NoticeRow';
import { NoticesLab } from './notices-lab';
import './notices.css';

/** Buttons whose actions say how they ended, and the list that draws it */
export function NoticesDemo() {
	const lab = useConstant(() => new NoticesLab());
	const { notices } = lab;
	const list = useRef<HTMLOListElement>(null);
	const shown = useObservable(notices.list$, []);

	useEffect(() => {
		const running = noticeList(notices, list.current as HTMLOListElement, { focusKey: 'F8' }).subscribe();

		return () => running.unsubscribe();
	}, [notices]);

	return (
		<>
			<div className="lab-row">
				<button type="button" className="lab-button" onClick={() => lab.save.run()}>Save</button>
				<button type="button" className="lab-button" onClick={() => lab.remove.run(lab.nextName())}>Remove a member</button>
				<button type="button" className="lab-button" onClick={() => lab.pay.run()}>Pay</button>
				<span className="lab-muted">Rest the pointer on a notice, or press F8 and then Escape.</span>
			</div>
			<ol ref={list} className="lab-notices" aria-label="Notices">
				{shown.map((notice) => <NoticeRow key={notice.id} notice={notice} onClose={() => notices.dismiss(notice.id)} />)}
			</ol>
		</>
	);
}
