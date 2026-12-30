import type { ReactiveController, ReactiveControllerHost } from "lit";
import { linkedAbortController } from "@telperion/js-utils/abort-signal/linked-abort-controller";
import { anchorPosition } from "@telperion/dom-utils/element/anchor-position/anchor-position";
import type { AnchorPlacement, AnchorSide } from "@telperion/dom-utils/element/anchor-position/anchor-placement";
import type { BlockPos, InlinePos } from "./position";

/** What the controller needs from `<tp-popover>` */
export interface AnchorFallbackHost extends ReactiveControllerHost, HTMLElement {
  /** The resolved anchor */
  readonly anchorElement: HTMLElement | null;
  /** Whether the anchor sits in another tree, where CSS anchor names do not reach */
  readonly anchorInOtherTree: boolean;
}

/**
 * Places `<tp-popover>` in engines without CSS anchor positioning (Safari before 26, Firefox
 * before 147), where its `anchor()` rules are dropped, and for an anchor in another tree than the
 * popover's (a light-DOM element for a popover in a shadow root), which CSS anchor names do not
 * reach across.
 *
 * While the popover is open it follows the anchor with `anchorPosition` from
 * `@telperion/dom-utils` and writes the result to `--tp-popover-fallback-x` / `-y`, which the
 * popover's `@supports not (anchor-name: …)` rule uses as `left` / `top`, and the anchor's width to
 * `--tp-popover-fallback-anchor-width`, which stands in for `anchor-size(width)` in
 * `--tp-popover-anchor-width`. The placement comes from
 * the same `data-pi` / `data-ti` / `data-pb` / `data-tb` attributes the CSS rules read, and flips
 * like the default `position-try-fallbacks`.
 */
export class AnchorFallbackController implements ReactiveController {
  /** Whether the engine lacks CSS anchor positioning, so the popover needs this controller */
  static readonly needed = typeof CSS !== "undefined" && !CSS.supports("anchor-name: --a");

  static readonly #BLOCK_SIDE: Record<BlockPos, AnchorSide> = { top: "start", middle: "center", bottom: "end" };

  /** The placement the popover's data attributes describe */
  static placementOf({ dataset }: Pick<HTMLElement, "dataset">): AnchorPlacement {
    return {
      inline: { floating: (dataset["pi"] ?? "center") as InlinePos, anchor: (dataset["ti"] ?? "center") as InlinePos },
      block: {
        floating: AnchorFallbackController.#BLOCK_SIDE[(dataset["pb"] ?? "bottom") as BlockPos],
        anchor: AnchorFallbackController.#BLOCK_SIDE[(dataset["tb"] ?? "top") as BlockPos],
      },
    };
  }

  readonly #host: AnchorFallbackHost;

  /** Ends with the connection: the toggle listener and any following */
  #connection: AbortController | null = null;

  /** Ends when the popover closes, or restarts the following when the anchor or the placement changes */
  #following: AbortController | null = null;

  constructor(host: AnchorFallbackHost) {
    this.#host = host;
    host.addController(this);
  }

  hostConnected(): void {
    this.#connection = new AbortController();
    // Before it shows: the first position lands before the first paint of the open popover
    this.#host.addEventListener("beforetoggle", this.#onBeforeToggle as EventListener, { signal: this.#connection.signal });
  }

  hostDisconnected(): void {
    this.#connection?.abort();
    this.#connection = null;
    this.#following = null;
  }

  hostUpdated(): void {
    // The host resolves its anchor and placement in its own `updated()`, which runs after this
    if (this.#following) void this.#host.updateComplete.then(() => this.#following && this.#follow());
  }

  #onBeforeToggle = (event: ToggleEvent): void => {
    if (event.newState === "open" && (AnchorFallbackController.needed || this.#host.anchorInOtherTree)) {
      void this.#follow();
    } else {
      this.#following?.abort();
      this.#following = null;
    }
  };

  /** Follows the anchor until the popover closes, disconnects or the following restarts */
  async #follow(): Promise<void> {
    this.#following?.abort();

    const anchor = this.#host.anchorElement;

    if (!this.#connection || !anchor) return;

    const following = (this.#following = linkedAbortController(this.#connection.signal));
    const placement = AnchorFallbackController.placementOf(this.#host);

    for await (const { x, y } of anchorPosition(this.#host, anchor, placement, { signal: following.signal })) {
      this.#host.style.setProperty("--tp-popover-fallback-x", `${x}px`);
      this.#host.style.setProperty("--tp-popover-fallback-y", `${y}px`);
      // A new position follows every resize of the anchor, so its width stays current too
      this.#host.style.setProperty("--tp-popover-fallback-anchor-width", `${anchor.getBoundingClientRect().width}px`);
    }
  }
}
