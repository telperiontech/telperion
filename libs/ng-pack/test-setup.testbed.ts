import '@angular/compiler';
import '@analogjs/vitest-angular/setup-snapshots';
import { getTestBed } from '@angular/core/testing';
import { BrowserTestingModule, platformBrowserTesting } from '@angular/platform-browser/testing';

// TestBed runs zoneless (Angular's default); specs wait for rendering with `fixture.whenStable()`.
// Server-render specs (`// @vitest-environment node`) get no browser platform: its DOM adapter can be
// set only once per process, and the server platform needs to set its own (Domino).
if (typeof document !== 'undefined') {
  getTestBed().initTestEnvironment(BrowserTestingModule, platformBrowserTesting());
}
