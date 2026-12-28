import { describe, expect, it } from "vitest";
import { releaseProblems } from "../scripts/check-release.mjs";

const files = {
  manifest: { version: "1.2.0", minAppVersion: "1.12.0" },
  pkg: { version: "1.2.0" },
  lock: { version: "1.2.0", packages: { "": { version: "1.2.0" } } },
  versions: { "1.1.0": "1.11.0", "1.2.0": "1.12.0" } as Record<string, string>,
};

describe("releaseProblems", () => {
  it("accepts matching versions, with and without a tag", () => {
    expect(releaseProblems(files)).toEqual([]);
    expect(releaseProblems(files, "1.2.0")).toEqual([]);
  });

  it.each([
    ["package.json", { pkg: { version: "1.1.0" } }],
    ["package-lock.json", { lock: { version: "1.1.0", packages: { "": { version: "1.2.0" } } } }],
    ["package-lock.json", { lock: { version: "1.2.0", packages: { "": { version: "1.1.0" } } } }],
    ["versions.json", { versions: { "1.1.0": "1.11.0" } }],
    ["versions.json", { versions: { "1.2.0": "1.11.0" } }],
  ])("names %s if it disagrees", (name, change) => {
    const problems = releaseProblems({ ...files, ...change });
    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain(name);
  });

  it.each(["v1.2.0", "1.2.1", ""])("rejects the tag %j", (tag) => {
    expect(releaseProblems(files, tag)).toHaveLength(1);
  });

  it.each(["1.2", "1.2.0-beta.1", "01.2.0"])("rejects the version %s, which is not x.y.z", (version) => {
    const same = {
      manifest: { version, minAppVersion: "1.12.0" },
      pkg: { version },
      lock: { version, packages: { "": { version } } },
      versions: { [version]: "1.12.0" },
    };
    expect(releaseProblems(same)).toHaveLength(1);
  });

  it.each(["", "1.12"])("rejects %j as the oldest Obsidian version", (minAppVersion) => {
    const change = { manifest: { version: "1.2.0", minAppVersion }, versions: { "1.2.0": minAppVersion } };
    expect(releaseProblems({ ...files, ...change })).toHaveLength(1);
  });
});
