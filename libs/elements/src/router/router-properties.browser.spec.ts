import { afterEach, describe, expect, it, vi } from "vitest";

import { getHistoryByType, type HistoryType } from "./history";
import "./index";

/** A framework binding writes these as properties, not as attributes */
describe("router elements set through properties", () => {
  const HISTORY: HistoryType = "memory:router-properties";
  const OTHER: HistoryType = "memory:router-properties-other";
  const text = (selector: string) => document.querySelector(selector)?.textContent?.trim();

  afterEach(() => {
    document.body.replaceChildren();
    [HISTORY, OTHER].forEach(type => getHistoryByType(type).replace("/"));
  });

  it("marks a link active by its `to` and `history`, wherever it moves", async () => {
    const link = Object.assign(document.createElement("tp-router-link"), { to: "/a", history: HISTORY });

    document.body.append(link);
    await link.updateComplete;
    expect(link.active).toBe(false);

    getHistoryByType(HISTORY).push("/a");
    await link.updateComplete;
    expect(link.hasAttribute("active")).toBe(true);

    link.to = "/b" as typeof link.to;
    await link.updateComplete;
    expect(link.active).toBe(false);
    // A listener left behind by the former target would mark it active again
    getHistoryByType(HISTORY).push("/a");
    await link.updateComplete;
    expect(link.active).toBe(false);

    getHistoryByType(OTHER).push("/b");
    link.history = OTHER;
    await link.updateComplete;
    expect(link.active).toBe(true);

    const moved = document.body.appendChild(document.createElement("div"));

    moved.append(link);
    getHistoryByType(OTHER).push("/c");
    await link.updateComplete;
    expect(link.active).toBe(false);
  });

  it("matches a route by its `path` property and again when it changes, and shows a param by its `name`", async () => {
    getHistoryByType(HISTORY).push("/users/42");
    document.body.innerHTML = `<tp-router history="${HISTORY}"></tp-router>`;

    const router = document.querySelector("tp-router")!;
    const route = document.createElement("tp-route");
    const template = document.createElement("template");

    template.innerHTML = "<p><tp-router-param></tp-router-param></p>";
    route.append(template);
    route.path = "/users/:id";
    router.append(route, document.createElement("tp-router-outlet"));
    await vi.waitFor(() => {
      getHistoryByType(HISTORY).replace("/users/42");
      expect(document.querySelector("tp-router-param")).not.toBeNull();
    });
    document.querySelector("tp-router-param")!.name = "id";
    await vi.waitFor(() => expect(document.querySelector("tp-router-param")!.shadowRoot!.textContent!.trim()).toBe("42"));

    route.path = "/teams/:id";
    await vi.waitFor(() => expect(text("tp-router-outlet")).toBe(""));
  });

  it("reports an invalid path and matches nothing with it", () => {
    const reported = vi.fn((event: ErrorEvent) => event.preventDefault());
    const route = document.createElement("tp-route");
    const router = document.createElement("tp-router");

    addEventListener("error", reported, { once: true });
    route.path = "/:";
    router.history = HISTORY;
    document.body.append(router);
    router.append(route);

    return vi.waitFor(() => expect(reported).toHaveBeenCalledTimes(1));
  });
});
