import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { SseClient } from '@telperion/ng-pack/sse-client';
import { map, retry, scan, switchMap, takeWhile, timer } from 'rxjs';

import { DeployLogEntry, DeployLogMessage } from '../core/api';
import { Ansi, AnsiSegment } from '../shared/ansi';

/** What the page shows of a deployment's log so far. */
interface DeployLogState {
  entries: (DeployLogEntry & { segments: AnsiSegment[] })[];
  /** The deployment's final status, once it has ended. */
  status: string | null;
  /** Why there is no log (the stream has ended). */
  error: string | null;
  /** The last read failed; the server goes on trying. */
  problem: string | null;
}

/**
 * The log of the deployment a deploy step started, live while it is shown: the server reads it
 * from the platform only while this stream is open, and ends the stream when the deployment ends.
 * A dropped connection reconnects and starts from the first entry. Debug entries are hidden unless
 * asked for. It follows the end of the log.
 */
@Component({
  selector: 'bcn-deploy-log',
  imports: [DatePipe],
  template: `
    @let l = log();
    <p class="mb-1 flex flex-wrap items-center gap-x-3 text-xs text-neutral-500">
      @if (l.status) {
        <span>The deployment has ended: {{ l.status }}.</span>
      } @else if (!l.error) {
        <span class="text-warning">Live</span>
      }
      <label class="flex items-center gap-1" [hidden]="hiddenCount() === 0">
        <input #debug type="checkbox" (change)="0" />
        Show {{ hiddenCount() }} debug entries
      </label>
    </p>
    @if (l.error) {
      <p class="text-sm text-danger" role="alert">{{ l.error }}</p>
    } @else {
      @if (l.problem) {
        <p class="mb-1 text-xs text-warning">{{ l.problem }}</p>
      }
      <div class="flex max-h-96 flex-col-reverse overflow-auto rounded border border-neutral-200 bg-neutral-50 p-2 font-mono text-xs leading-5 dark:border-neutral-800 dark:bg-neutral-950">
        <div>
          @for (e of l.entries; track $index) {
            @if (!e.hidden || debug.checked) {
              <div class="flex gap-3" [class.text-neutral-400]="e.hidden" [class.text-danger]="e.stream === 'stderr'">
                <span class="shrink-0 text-neutral-400 select-none">{{ e.at | date: 'HH:mm:ss' }}</span>
                <span class="min-w-0 whitespace-pre-wrap break-all">@if (e.command) {<span class="text-primary">$ {{ e.command }}</span>{{ '\\n' }}}@for (s of e.segments; track $index) {<span [class]="s.classes">{{ s.text }}</span>}</span>
              </div>
            }
          } @empty {
            <p class="text-neutral-500">No entries yet.</p>
          }
        </div>
      </div>
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DeployLog {
  private static readonly RECONNECT_MS = 5000;

  private static readonly EMPTY: DeployLogState = { entries: [], status: null, error: null, problem: null };

  /** Folds a message into the state; entries are placed at their index, so a repeat replaces. */
  private static reduce(state: DeployLogState, m: DeployLogMessage): DeployLogState {
    switch (m.type) {
      case 'entries':
        return {
          ...state,
          problem: null,
          entries: [
            ...state.entries.slice(0, m.from ?? state.entries.length),
            ...m.entries.map(e => ({ ...e, segments: Ansi.segments(e.output) })),
          ],
        };
      case 'end':
        return { ...state, problem: null, status: m.status };
      case 'error':
        return { ...state, error: m.message };
      case 'problem':
        return { ...state, problem: m.message };
    }
  }

  readonly #sse = inject(SseClient);

  readonly run = input.required<number>();
  readonly step = input.required<string>();

  readonly #url = computed(() => `/api/runs/${this.run()}/steps/${encodeURIComponent(this.step())}/logs/deploy`);

  protected readonly log = toSignal(
    toObservable(this.#url).pipe(
      switchMap(url =>
        this.#sse.start<string>(url).pipe(
          map(data => JSON.parse(data) as DeployLogMessage),
          takeWhile(m => m.type !== 'end' && m.type !== 'error', true),
          scan(DeployLog.reduce, DeployLog.EMPTY),
          retry({ delay: () => timer(DeployLog.RECONNECT_MS) }),
        ),
      ),
    ),
    { initialValue: DeployLog.EMPTY },
  );

  protected readonly hiddenCount = computed(() => this.log().entries.filter(e => e.hidden).length);
}
