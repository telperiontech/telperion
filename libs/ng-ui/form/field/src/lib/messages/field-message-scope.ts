import { ErrorHandler, inject, InjectionToken, Injector, type Signal, signal } from "@angular/core";
import { toSignal } from "@angular/core/rxjs-interop";
import { toObservable } from "@telperion/ng-pack/utils";
import { catchError, EMPTY, type Observable, switchMap } from "rxjs";

import type { FieldInfoUnit } from "../field-info-unit";
import { DEFAULT_FIELD_MESSAGES, type FieldErrorMessages, type FieldInfoLabels, type FieldMessage, type FieldMessages, type FieldMessagesSource } from "./field-messages";

/**
 * The messages of one place (the app, a route, a component, a form, a field) over those of the place
 * around it: a text its own messages lack is looked up in the next one, up to the English defaults.
 */
export class FieldMessageScope {
  /** The outermost scope: the English defaults. */
  static readonly defaults = new FieldMessageScope(signal(DEFAULT_FIELD_MESSAGES));

  /**
   * A scope of the messages a source gives over time, in the scope around it. Messages stay until the
   * source gives the next ones; a source that fails is reported to Angular's `ErrorHandler` and leaves
   * the messages as they are. Needs an injection context.
   *
   * @param sources The source of the moment; a new one takes over once it gives messages
   * @param parent The scope around it
   */
  static from(sources: Observable<FieldMessagesSource | null | undefined>, parent: FieldMessageScope): FieldMessageScope {
    const injector = inject(Injector);
    const errors = inject(ErrorHandler);
    const messages = sources.pipe(
      switchMap(source => toObservable<FieldMessages | null | undefined>(source, injector).pipe(
        catchError((error: unknown) => {
          errors.handleError(error);

          return EMPTY;
        }),
      )),
    );

    return new FieldMessageScope(toSignal(messages, { initialValue: null }), parent);
  }

  /** The text of a message for an error's value: a function's result, or the text with its `{name}`s filled in. */
  private static text(message: FieldMessage, value: unknown): string {
    return typeof message === "function"
      ? message(value)
      : message.replace(/\{(\w+)\}/g, (placeholder, name: string) => String((value as Record<string, unknown> | null)?.[name] ?? placeholder));
  }

  constructor(
    private readonly messages: Signal<FieldMessages | null | undefined>,
    private readonly parent: FieldMessageScope | null = null,
  ) {}

  /**
   * The text of an error, or its name and value when no scope words it. Reads signals, so a
   * `computed` around it follows the messages.
   *
   * @param name The name of the error, as in `control.errors`
   * @param value The value of the error
   * @param unit What the field's value consists of; `choices` prefers a scope's `choices` texts
   */
  message(name: string, value: unknown, unit: FieldInfoUnit = "characters"): string {
    const message = this.find(name, unit);

    return message === undefined ? `${name}: ${JSON.stringify(value)}` : FieldMessageScope.text(message, value);
  }

  /** The name of a part of the info line. Reads signals, as {@link message} does. */
  label(part: keyof FieldInfoLabels): string {
    return this.messages()?.labels?.[part] ?? this.parent?.label(part) ?? "";
  }

  private find(name: string, unit: FieldInfoUnit): FieldMessage | undefined {
    const own = this.messages();
    const byUnit = own?.[unit] as FieldErrorMessages | undefined;

    return byUnit?.[name] ?? own?.[name] as FieldMessage | undefined ?? this.parent?.find(name, unit);
  }
}

/** The messages where a field is: set with `provideFieldMessages` or `[tuiFieldMessages]`. */
export const FIELD_MESSAGE_SCOPE = new InjectionToken<FieldMessageScope>("FIELD_MESSAGE_SCOPE", {
  factory: () => FieldMessageScope.defaults,
});
