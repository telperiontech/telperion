import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { DomSanitizer } from '@angular/platform-browser';
import { TimesPipe } from '@telperion/ng-pack/common';
import { IframeAutoSizeClientDirective, IframeAutoSizeDirective } from '@telperion/ng-pack/iframe-auto-size';
import { Demo } from '../../demos';

/** The channel both ends of the iframe demo use */
const CHANNEL = 'ng-pack-iframe-demo';

/** The framed page: it reports the size of its content, which grows and shrinks with its lines */
@Component({
	selector: 'lab-framed-page',
	imports: [IframeAutoSizeClientDirective, TimesPipe],
	template: `
		<section class="lab-card" [tngIframeAutoSizeClient]="channel">
			<p class="lab-muted">The framed page</p>
			<ol class="lab-log">
				@for (line of lines() | times; track line) {
					<li>Line {{ line + 1 }}</li>
				}
			</ol>
			<div class="lab-row">
				<button type="button" class="lab-button" (click)="lines.set(lines() + 1)">Add a line</button>
				<button type="button" class="lab-button lab-button-quiet" [disabled]="!lines()" (click)="lines.set(lines() - 1)">Remove one</button>
			</div>
		</section>
	`,
	changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FramedPage {
	protected readonly channel = CHANNEL;
	/** How many lines the page shows */
	protected readonly lines = signal(2);
}

/** A page that frames another and sizes the frame to it, on the CSS variables the directive sets */
@Component({
	selector: 'lab-iframe-demo',
	imports: [IframeAutoSizeDirective],
	template: `
		<div class="lab-card">
			<p class="lab-muted">The framing page</p>
			<iframe class="lab-auto-frame" [src]="src" [tngIframeAutoSize]="channel" title="Framed page"></iframe>
		</div>
	`,
	changeDetection: ChangeDetectionStrategy.OnPush,
})
export class IframeDemo {
	protected readonly channel = CHANNEL;
	protected readonly src = inject(DomSanitizer).bypassSecurityTrustResourceUrl(`index.html?${new URLSearchParams(Demo.params('framed'))}`);
}
