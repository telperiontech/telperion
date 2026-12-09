import { css } from "lit";

import { adoptDocumentStyles } from "@telperion/dom-utils/style/adopt-document-styles";

/**
 * Document-level defaults:
 * - `tp-portal` never renders in place; its content only shows in an outlet.
 * - `tp-portal-outlet` is layout-transparent so projected content behaves as
 *   if it were a direct child of the outlet's parent. Override freely.
 * - `tp-portal-outlet-fallback` is layout-transparent too, and hidden while
 *   its outlet is `active`. The hide rule is `!important` on purpose: it
 *   reflects state, so a consumer's `display` styling must not reveal it.
 */
const portalStyles = css`
  :where(tp-portal) { display: none; }
  :where(tp-portal-outlet) { display: contents; }
  :where(tp-portal-outlet-fallback) { display: contents; }
  tp-portal-outlet[active] > tp-portal-outlet-fallback { display: none !important; }
`;

/**
 * Adopts the portal defaults into the document. Called when a portal element
 * connects, so importing the module has no effect; repeated calls adopt the
 * sheet once.
 */
export function injectPortalStyles(): void {
  adoptDocumentStyles(portalStyles);
}
