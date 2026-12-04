import { InputFocusWatcherDirective } from "./input-fw.directive";
import { SelectFocusWatcherDirective } from "./select-fw.directive";

export const NATIVE_FOCUS_WATCHERS = [
  InputFocusWatcherDirective,
  SelectFocusWatcherDirective
];

export * from "./focus-watcher";
export * from "./input-fw.directive";
export * from "./select-fw.directive";
