import { describe, expect, it, vi } from "vitest";

import { languageLoaderFrom } from "./language-loader-from";

describe("languageLoaderFrom", () => {
  const registration = [{ name: "yaml", scopeName: "source.yaml", patterns: [], repository: {} }];

  it("loads a listed language through its own import", async () => {
    const yaml = vi.fn(async () => ({ default: registration }));
    const loader = languageLoaderFrom({ yaml, yml: yaml });

    await expect(loader("yaml")).resolves.toBe(registration);
    await expect(loader("yml")).resolves.toBe(registration);
    expect(yaml).toHaveBeenCalledTimes(2);
  });

  it("resolves other names, inherited keys included, to undefined without importing", async () => {
    const yaml = vi.fn(async () => ({ default: registration }));
    const loader = languageLoaderFrom({ yaml });

    await expect(loader("ts")).resolves.toBeUndefined();
    await expect(loader("constructor")).resolves.toBeUndefined();
    expect(yaml).not.toHaveBeenCalled();
  });
});
