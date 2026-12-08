import { HttpClient } from '@angular/common/http';
import { inject, Injectable, signal } from '@angular/core';
import type { ApiAuth } from '@telperion/ng-pack/http';
import { map, tap } from 'rxjs';

/** The http demo's session: the token the lab's API issued last, renewed through an anonymous `@` request */
@Injectable({ providedIn: 'root' })
export class DemoSession implements ApiAuth {
	readonly #http = inject(HttpClient);
	readonly token = signal<string | null>(null);

	refresh() {
		return this.#http.post<{ token: string }>('@/auth/refresh', null).pipe(
			map(({ token }) => token),
			tap((token) => this.token.set(token)),
		);
	}

	end() {
		this.token.set(null);
	}
}
