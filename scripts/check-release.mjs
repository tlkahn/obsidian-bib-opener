// Compares the versions in all files, and with a tag: node scripts/check-release.mjs [tag]
import { readFileSync } from "node:fs";
import { argv, exit } from "node:process";
import { pathToFileURL } from "node:url";

/**
 * Obsidian finds a release by a tag that equals the version in manifest.json, without a "v".
 * @param {{
 *   manifest: { version: string, minAppVersion: string },
 *   pkg: { version: string },
 *   lock: { version: string, packages: Record<string, { version?: string }> },
 *   versions: Record<string, string>,
 * }} files
 * @param {string} [tag]
 * @returns {string[]}
 */
export function releaseProblems({ manifest, pkg, lock, versions }, tag) {
  const { version, minAppVersion } = manifest;
  const problems = [];
  for (const [name, value] of Object.entries({ version, minAppVersion })) {
    if (!/^(0|[1-9]\d*)(\.(0|[1-9]\d*)){2}$/.test(value)) problems.push(`manifest.json: ${name} "${value}" is not x.y.z`);
  }
  if (pkg.version !== version) problems.push(`package.json: version is ${pkg.version}, expected ${version}`);
  if (lock.version !== version || lock.packages[""]?.version !== version) {
    problems.push(`package-lock.json: version is not ${version}. Run npm install`);
  }
  if (versions[version] !== minAppVersion) {
    problems.push(`versions.json: "${version}" is ${versions[version] ?? "missing"}, expected ${minAppVersion}`);
  }
  if (tag !== undefined && tag !== version) problems.push(`The tag "${tag}" has to be exactly "${version}"`);
  return problems;
}

if (argv[1] && import.meta.url === pathToFileURL(argv[1]).href) {
  const read = (name) => JSON.parse(readFileSync(new URL(`../${name}`, import.meta.url), "utf8"));
  const files = {
    manifest: read("manifest.json"),
    pkg: read("package.json"),
    lock: read("package-lock.json"),
    versions: read("versions.json"),
  };
  const problems = releaseProblems(files, argv[2]);
  for (const problem of problems) console.error(problem);
  if (problems.length > 0) exit(1);
  console.log(`Versions match: ${files.manifest.version}`);
}
