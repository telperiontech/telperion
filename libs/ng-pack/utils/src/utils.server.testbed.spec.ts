// @vitest-environment node
// Like a real server: no browser DOM, so the entry point must load without browser globals such as `Document`

import { Component, signal } from '@angular/core';
import { bootstrapApplication, type BootstrapContext } from '@angular/platform-browser';
import { provideServerRendering, renderApplication } from '@angular/platform-server';
import { provideEventModifiersPlugin, signalize } from '@telperion/ng-pack/utils';

@Component({
  selector: 'tng-root',
  template: '<button (click.pd)="(0)">{{ greeting() }}, {{ name() }}</button>',
})
class App {
  readonly greeting = signalize('Hello');
  readonly name = signalize(signal('server'));
}

const document = `<!doctype html><html><head><title>App</title></head><body><tng-root></tng-root></body></html>`;

function bootstrap(context: BootstrapContext) {
  return bootstrapApplication(App, { providers: [provideServerRendering(), provideEventModifiersPlugin()] }, context);
}

describe('@telperion/ng-pack/utils on the server', () => {
  it('loads, renders signalize() values and binds a modified event', async () => {
    const html = await renderApplication(bootstrap, { document, url: '/' });

    expect(html).toContain('Hello, server</button>');
  });
});
