import { ApiReplies, type ApiRoutes } from '@osw/lab/server';
import type { Member, MemberInvite } from '../../demos';
import { MEMBERS } from './members';

/** The team of the pager and form demos: page through it with a search, invite one more */
export class MemberRoutes {
	/** Members invited through the form demo; kept while the Service Worker runs, so the pager lists them too */
	static readonly #invited: Member[] = [];

	static #members(): readonly Member[] {
		return [...MEMBERS, ...MemberRoutes.#invited];
	}

	/** A query parameter as a whole number in `[min, max]`, else `fallback` */
	static #int(url: URL, name: string, fallback: number, min: number, max: number): number {
		const value = Number(url.searchParams.get(name) ?? fallback);

		return Number.isInteger(value) ? Math.min(Math.max(value, min), max) : fallback;
	}

	static readonly routes: ApiRoutes = {
		// `?page&pageSize&search`, answered with a `Page` as nest-pack's `Page.of` serializes it
		'GET members': async (_request, url) => {
			const search = (url.searchParams.get('search') ?? '').trim().toLowerCase();
			const pageSize = MemberRoutes.#int(url, 'pageSize', 25, 1, 100);
			const matching = MemberRoutes.#members().filter((member) => `${member.name} ${member.email}`.toLowerCase().includes(search));
			const page = MemberRoutes.#int(url, 'page', 1, 1, Number.MAX_SAFE_INTEGER);
			const items = matching.slice((page - 1) * pageSize, page * pageSize);

			return ApiReplies.json(200, { items, total: matching.length, page, pageSize }, `${items.length} of ${matching.length}`);
		},

		'POST members': async (request) => {
			const invite = (await request.json()) as MemberInvite;
			const email = invite.email.trim().toLowerCase();

			if (MemberRoutes.#members().some((member) => member.email === email)) {
				return ApiReplies.json(409, { message: `${email} is already on the team` }, 'duplicate email');
			}

			const member: Member = { ...invite, name: invite.name.trim(), email, id: MemberRoutes.#members().length + 1 };

			MemberRoutes.#invited.push(member);

			return ApiReplies.json(201, member, `invited #${member.id}`);
		},
	};
}
