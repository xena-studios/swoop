#!/usr/bin/env node
// Swoop's version, in every file that has to say it. Cargo.toml's [workspace.package] decides.
//
//   node scripts/version.mjs           fails when a file says something else (CI)
//   node scripts/version.mjs 0.2.0     writes a new version everywhere
//   node scripts/version.mjs --print   prints it
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const read = (file) => readFileSync(root + file, "utf8");

const SOURCE = ["Cargo.toml", /(?<=^\[workspace\.package\]\n(?:(?!\[).*\n)*?version = ")[^"]+/m];
/** Each file, and where in it the version is. Every match counts. */
const COPIES = [
  ["Cargo.lock", /(?<=^name = "swoop-(?:core|cli|desktop)"\nversion = ")[^"]+/gm],
  ["mods/gradle.properties", /(?<=^mod_version=).+/gm],
  ["mods/beacon-fabric/gradle.properties", /(?<=^mod_version=).+/gm],
  ["mods/modern/gradle.properties", /(?<=^mod\.version=).+/gm],
  // Java annotations need the version written out.
  ...[
    "swoop-1.8.9/src/forge/java/com/swoopclient/mc/core/forge/SwoopCoreForge.java",
    "swoop-1.8.9/src/forge/java/com/swoopclient/mc/forge/SwoopForge.java",
    "swoop-beacon-velocity/src/main/java/com/swoopclient/beacon/velocity/SwoopBeaconVelocity.java",
  ].map((f) => [`mods/${f}`, /(?<=^(?:\/\*)?@(?:Mod|Plugin)\(.*\bversion = ")[^"]+/gm]),
  ...["app", "site", "api"].map((a) => [
    `web/apps/${a}/package.json`,
    /(?<=^ {2}"version": ")[^"]+/gm,
  ]),
];

const current = read(SOURCE[0]).match(SOURCE[1])?.[0];
if (!current) throw new Error("no version in Cargo.toml");
const arg = process.argv[2];

if (arg === "--print") {
  console.log(current);
} else if (arg) {
  if (!/^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/.test(arg)) {
    console.error(`${arg} isn't a version like 0.2.0 or 0.2.0-beta.1`);
    process.exit(2);
  }
  for (const [file, where] of [SOURCE, ...COPIES])
    writeFileSync(root + file, read(file).replace(where, arg));
  console.log(`${current} -> ${arg}. Now run scripts/sync-mods.sh: the jars carry it too.`);
} else {
  let wrong = 0;
  for (const [file, where] of COPIES) {
    const found = read(file).match(where) ?? ["no version"];
    for (const v of found.filter((v) => v !== current)) {
      console.error(`${file} says ${v}, Cargo.toml says ${current}`);
      wrong++;
    }
  }
  if (wrong) {
    console.error("Run: node scripts/version.mjs <version>");
    process.exit(1);
  }
  console.log(`Every file says ${current}.`);
}
