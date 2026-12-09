import { NgComponentOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, ViewEncapsulation } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { LabApi } from '@osw/lab/frame';
import { Demo } from '../demos';
import { DEMOS } from './demos';
import { LabServer } from './lab-server';

/**
 * One demo, rendered once the lab's API (its Service Worker) controls the frame: every demo waits
 * for it, so the fetch demos' first requests reach it.
 */
@Component({
	selector: 'lab-root',
	imports: [NgComponentOutlet],
	template: `
		@if (server().ready) {
			<ng-container *ngComponentOutlet="demo" />
		} @else {
			<p class="lab-muted">{{ server().text }}</p>
		}
	`,
	styleUrl: './lab.css',
	encapsulation: ViewEncapsulation.None,
	changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LabApp {
	protected readonly demo = DEMOS[Demo.fromUrl(new URL(location.href))];
	protected readonly server = toSignal(LabServer.api.state$, { initialValue: LabApi.starting });
}
