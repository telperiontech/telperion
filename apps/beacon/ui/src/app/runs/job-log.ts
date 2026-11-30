import { NgTemplateOutlet } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { fetcherSignal } from '@telperion/ng-pack/fetcher-signal';

import { JobLogTail } from '../core/api';
import { Ansi, AnsiSegment } from '../shared/ansi';

/** A line of a GitHub Actions log. */
interface LogLine {
  /** HH:mm:ss of its timestamp, if it has one. */
  time: string;
  kind: 'error' | 'warning' | 'notice' | 'command' | 'debug' | 'plain';
  /** The classes of its kind. */
  classes: string;
  segments: AnsiSegment[];
}

/** Lines outside a group, or a ##[group] … ##[endgroup] block. */
type LogBlock = { group: null; lines: LogLine[] } | { group: string; lines: LogLine[]; failed: boolean };

/**
 * A finished CI job's log, loaded when shown: its last MB (the rest can be downloaded), with
 * GitHub's ##[group] blocks folded, errors and warnings marked, and ANSI colours kept. It opens at
 * its end.
 */
@Component({
  selector: 'bcn-job-log',
  template: `
    @if (log(); as l) {
      <p class="mb-1 flex flex-wrap gap-x-3 text-xs text-neutral-500">
        @if (l.start > 0) {
          <span>The last {{ shown() }} of {{ total() }}.</span>
        }
        <a [href]="downloadUrl()" class="hover:underline">Download the full log</a>
      </p>
      <div class="flex max-h-96 flex-col-reverse overflow-auto rounded border border-neutral-200 bg-neutral-50 p-2 font-mono text-xs leading-5 dark:border-neutral-800 dark:bg-neutral-950">
        <div>
          @for (block of blocks(); track $index) {
            @if (block.group === null) {
              @for (line of block.lines; track $index) {
                <ng-container *ngTemplateOutlet="lineTpl; context: { $implicit: line }" />
              }
            } @else {
              <details [attr.open]="block.failed ? '' : null">
                <summary class="cursor-pointer whitespace-pre-wrap" [class.text-danger]="block.failed">{{ block.group }}</summary>
                <div class="ml-4">
                  @for (line of block.lines; track $index) {
                    <ng-container *ngTemplateOutlet="lineTpl; context: { $implicit: line }" />
                  }
                </div>
              </details>
            }
          }
        </div>
      </div>
    } @else if (message(); as m) {
      <p class="text-sm text-neutral-500">{{ m }}</p>
    } @else {
      <p class="text-sm text-neutral-500">Loading the log…</p>
    }

    <ng-template #lineTpl let-line>
      <div class="flex gap-3" [class]="line.classes">
        <span class="shrink-0 text-neutral-400 select-none">{{ line.time }}</span>
        <span class="min-w-0 whitespace-pre-wrap break-all">@for (s of line.segments; track $index) {<span [class]="s.classes">{{ s.text }}</span>}</span>
      </div>
    </ng-template>
  `,
  imports: [NgTemplateOutlet],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class JobLog {
  /** How much of a log is loaded: its last MB. */
  private static readonly TAIL = 1 << 20;

  // GitHub prefixes every line with an ISO timestamp: 2026-01-01T10:00:00.1234567Z
  private static readonly STAMP = /^\uFEFF?(\d{4}-\d\d-\d\dT(\d\d:\d\d:\d\d)(?:\.\d+)?Z) ?/;
  private static readonly COMMAND = /^##\[(group|endgroup|error|warning|notice|debug|command)\]/;

  private static readonly LINE_CLASSES: Record<LogLine['kind'], string> = {
    error: 'text-danger',
    warning: 'text-warning',
    notice: 'text-primary',
    command: 'text-primary',
    debug: 'text-neutral-400',
    plain: '',
  };

  /** Parses a GitHub Actions log into lines and ##[group] blocks. */
  private static parse(text: string): LogBlock[] {
    const blocks: LogBlock[] = [];
    let open: Extract<LogBlock, { group: string }> | null = null;
    const outside = (): LogLine[] => {
      const last = blocks.at(-1);

      if (last && last.group === null) return last.lines;

      const lines: LogLine[] = [];

      blocks.push({ group: null, lines });

      return lines;
    };

    for (const raw of text.split('\n')) {
      if (raw === '') continue;

      const stamp = JobLog.STAMP.exec(raw);
      const time = stamp?.[2] ?? '';
      let rest = stamp ? raw.slice(stamp[0].length) : raw;
      const command = JobLog.COMMAND.exec(rest);
      let kind: LogLine['kind'] = 'plain';

      if (command) {
        rest = rest.slice(command[0].length);

        if (command[1] === 'group') {
          open = { group: rest, lines: [], failed: false };
          blocks.push(open);

          continue;
        }

        if (command[1] === 'endgroup') {
          open = null;

          continue;
        }

        kind = command[1] as LogLine['kind'];
      } else if (rest.startsWith('[command]')) {
        rest = rest.slice('[command]'.length);
        kind = 'command';
      }

      const line: LogLine = { time, kind, classes: JobLog.LINE_CLASSES[kind], segments: Ansi.segments(rest) };

      if (open) {
        open.lines.push(line);
        open.failed ||= kind === 'error';
      } else {
        outside().push(line);
      }
    }

    return blocks;
  }

  private static size(bytes: number): string {
    return bytes >= 1 << 20 ? `${(bytes / (1 << 20)).toFixed(1)} MB` : `${Math.ceil(bytes / 1024)} KB`;
  }

  readonly run = input.required<number>();
  readonly step = input.required<string>();
  readonly job = input.required<string>();

  readonly #url = computed(
    () => `/api/runs/${this.run()}/steps/${encodeURIComponent(this.step())}/logs/jobs/${encodeURIComponent(this.job())}`,
  );

  protected readonly log = fetcherSignal<JobLogTail | null>({
    url: this.#url,
    queryParams: { tail: String(JobLog.TAIL) },
    fallback: null,
  });

  protected readonly downloadUrl = computed(() => `${this.#url()}?download=1`);

  protected readonly blocks = computed(() => JobLog.parse(this.log()?.text ?? ''));

  protected readonly shown = computed(() => JobLog.size((this.log()?.size ?? 0) - (this.log()?.start ?? 0)));
  protected readonly total = computed(() => JobLog.size(this.log()?.size ?? 0));

  /** Why there is no log: the server's word for it (e.g. the job has not finished). */
  protected readonly message = computed(() => {
    const err = this.log.error();

    if (!err) return null;

    return err instanceof HttpErrorResponse && typeof err.error?.error === 'string' ? err.error.error : 'The log could not be read.';
  });
}
