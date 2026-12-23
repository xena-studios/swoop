// Writes THIRD-PARTY-NOTICES.txt: the licences of everything that ships inside Swoop that
// isn't Swoop's own code:
//   - npm packages in the app's window, including those of the workspace packages it uses
//     (@swoop/tokens' fonts, @raptr/protocol): `pnpm --filter "@swoop/app..." licenses
//     list --prod --json`;
//   - the fonts among them (SIL OFL 1.1), in a part of their own;
//   - Rust crates in the launcher and swoop-cli (cargo-about on this workspace);
//   - Rust crates in the `raptr` sidecar (cargo-about on Raptr's raptr-cli);
//   - Java libraries inside the Swoop mod jars the app installs (Mixin and the ASM it
//     relocates, shaded into the legacy Forge jars): fixed texts in .github/notices/.
// usage: node third-party-notices.mjs <swoop cargo-about output> <raptr cargo-about output>
//          <pnpm licenses json> <out file>
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const [swoopRust, raptrRust, npmFile, out] = process.argv.slice(2);
if (!swoopRust || !raptrRust || !npmFile || !out) {
  throw new Error(
    "usage: third-party-notices.mjs <swoop cargo-about> <raptr cargo-about> <pnpm json> <out>",
  );
}

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..", "..");
const rule = "=".repeat(80);
const thin = "-".repeat(80);

/** The package's own licence file(s), which carry its copyright lines. */
function licenceText(dir) {
  let names = [];
  try {
    names = readdirSync(dir).filter((f) => /^(licen[cs]e|copying|notice|ofl)/i.test(f));
  } catch {
    return "";
  }
  return names
    .sort()
    .map((f) => readFileSync(join(dir, f), "utf8").trim())
    .join("\n\n");
}

const npm = JSON.parse(readFileSync(npmFile, "utf8"));
const all = Object.values(npm)
  .flat()
  .filter((p) => !p.name.startsWith("@swoop/") && !p.name.startsWith("@raptr/"))
  .sort((a, b) => a.name.localeCompare(b.name));
const isFont = (p) => p.name.startsWith("@fontsource");
const fonts = all.filter(isFont);
const packages = all.filter((p) => !isFont(p));

// Every font @swoop/tokens depends on must be here: a missing one means the pnpm listing
// didn't include the workspace packages (the `...` in the filter).
const tokens = JSON.parse(readFileSync(join(root, "web/packages/tokens/package.json"), "utf8"));
const missing = Object.keys(tokens.dependencies ?? {}).filter(
  (name) => !all.some((p) => p.name === name),
);
if (missing.length) {
  throw new Error(`not in the pnpm licence list: ${missing.join(", ")} (from @swoop/tokens)`);
}

function section(p) {
  const body = p.paths.map(licenceText).find((t) => t) ?? "";
  let s = `\n${thin}\n${p.name} ${p.versions.join(", ")}: ${p.license}${p.homepage ? `\n${p.homepage}` : ""}\n${thin}\n`;
  s += body ? `${body}\n` : `Licensed under ${p.license}; the package has no licence file.\n`;
  return s;
}

const java = [
  {
    name: "Mixin 0.7.11 (Forge 1.7.10 to 1.11.2) and 0.8.5 (Forge 1.12.2)",
    licence: "MIT",
    url: "https://github.com/SpongePowered/Mixin",
    file: "mixin-LICENSE.txt",
  },
  {
    name: "ASM 5, relocated by Mixin 0.7 to org.spongepowered.asm.lib",
    licence: "BSD-3-Clause",
    url: "https://asm.ow2.io",
    file: "asm-LICENSE.txt",
  },
];

let text = `Third-party notices for Swoop

Swoop is AGPL-3.0 (see LICENSE). It includes the open-source software below, each under
its own licence:

  Part 1  JavaScript packages in the app's window
  Part 2  Fonts: the app's window, and bitmaps of DM Sans, Epilogue and Pixelify Sans
          inside every Swoop Core mod jar (which carry the licence too)
  Part 3  Rust crates in the launcher and swoop-cli
  Part 4  Rust crates in the bundled \`raptr\` engine (the Host tab). raptr itself is
          AGPL-3.0, from https://github.com/xena-studios/raptr
  Part 5  Java libraries inside the Swoop mods the app installs: the Forge builds for
          1.7.10 to 1.12.2 carry Mixin, and the ones on Mixin 0.7 its relocated copy of ASM

Java runtimes (Azul Zulu), Minecraft, the mod loaders themselves (Fabric, Legacy Fabric,
Quilt, Forge, NeoForge), other mods and the version artwork are downloaded when used and
are not part of this app.

${rule}
PART 1: JavaScript packages (the app's window)
${rule}
`;
for (const p of packages) text += section(p);

text += `\n${rule}\nPART 2: Fonts (SIL Open Font License 1.1)\n${rule}\n`;
for (const p of fonts) text += section(p);

text += `\n${rule}\nPART 3: Rust crates (the launcher and swoop-cli)\n${rule}\n`;
text += readFileSync(swoopRust, "utf8");

text += `\n${rule}\nPART 4: Rust crates (the raptr engine)\n${rule}\n`;
text += readFileSync(raptrRust, "utf8");

text += `\n${rule}\nPART 5: Java libraries (inside the Swoop mod jars)\n${rule}\n`;
for (const j of java) {
  const body = readFileSync(join(here, "..", "notices", j.file), "utf8").trim();
  text += `\n${thin}\n${j.name}: ${j.licence}\n${j.url}\n${thin}\n${body}\n`;
}

writeFileSync(out, text);
console.log(
  `${out}: ${packages.length} npm packages, ${fonts.length} fonts, the Rust crates of Swoop and raptr, ${java.length} Java libraries`,
);
