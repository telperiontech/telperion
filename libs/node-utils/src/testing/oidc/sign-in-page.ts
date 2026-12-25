import { escapeHtml } from '@telperion/js-utils/string/escape-html';

import type { TestOidcAccount } from './test-oidc-provider-options';

/** The parameter in which {@link signInPage} says who signs in: a subject, or nothing to decline */
export const LOGIN_AS = 'login_as';

/**
 * The page of the test provider's authorization endpoint: a link per account, back to the endpoint with
 * {@link LOGIN_AS}, and one to decline
 */
export function signInPage(query: URLSearchParams, accounts: readonly TestOidcAccount[]): string {
  const choices = [
    ...accounts.map(({ subject, name, email }) => ({ subject, text: `${name ?? subject} (${email ?? 'no email'})` })),
    { subject: '', text: 'Decline' },
  ];
  const links = choices.map(({ subject, text }) => {
    const href = `?${new URLSearchParams([...query, [LOGIN_AS, subject]])}`;

    return `<li><a href="${escapeHtml(href)}">${escapeHtml(text)}</a></li>`;
  });

  return `<!doctype html><html lang="en"><title>Test sign-in</title><h1>Sign in (test provider)</h1><ul>${links.join('')}</ul></html>`;
}
