import type { StorageUsage } from '@telperion/dom-utils/storage';
import { formatBytes } from '@telperion/js-utils/string/format-bytes';

/** Usage against quota, as a bar and in numbers */
export function UsageBar({ usage }: { usage: StorageUsage }) {
	return (
		<>
			<div className="lab-bar" role="meter" aria-label="Share of the quota in use" aria-valuemin={0} aria-valuemax={100} aria-valuenow={usage.percent}>
				<div className="lab-bar-fill" style={{ width: `${usage.percent}%` }} />
			</div>
			<dl className="lab-facts">
				<dt>usage</dt>
				<dd>{formatBytes(usage.usage)}</dd>
				<dt>quota</dt>
				<dd>{formatBytes(usage.quota)}</dd>
				<dt>free</dt>
				<dd>{formatBytes(usage.free)}</dd>
				<dt>percent</dt>
				<dd>{usage.percent.toPrecision(3)} %</dd>
			</dl>
		</>
	);
}
