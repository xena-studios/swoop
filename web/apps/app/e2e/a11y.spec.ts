// axe-core on every screen, in dark and light. Fails on serious or critical issues; moderate
// ones are listed in the output (docs/a11y.md says which are known).
import { expect, test } from "@playwright/test";
import { axe, settle } from "./helpers";

/** [label, path after the origin]. `?empty` is a first run (no instances). */
const ROUTES: [string, string][] = [
  ["play first run", "/?empty#/"],
  ["play", "/#/"],
  ["library", "/#/instances/"],
  ["new instance", "/#/instances/new"],
  ["new: version", "/#/instances/new?step=version"],
  ["new: modpack", "/#/instances/new?step=modpack"],
  ["new: import", "/#/instances/new?step=import"],
  ["new: summary", "/#/instances/new?step=customize"],
  ["copy setup", "/#/instances/copy"],
  ["instance", "/#/instances/PvP%201.8.9"],
  ["suggestions", "/#/instances/Survival"],
  ["stats", "/#/stats"],
  ["discover", "/#/mods"],
  ["discover: mods", "/#/mods?type=mod&for=*"],
  ["discover: FTB", "/#/mods?source=ftb"],
  ["discover: CurseForge, out of reach", "/?cfdown#/mods?source=curseforge"],
  ["discover: CurseForge", "/#/mods?source=curseforge&type=mod&for=*"],
  ["discover: project", "/#/mods?type=mod&project=AANobbMI"],
  ["discover: project gallery", "/#/mods?type=mod&project=AANobbMI&tab=gallery"],
  ["discover: project versions", "/#/mods?type=mod&project=AANobbMI&tab=versions"],
  ["discover: project changelog", "/#/mods?type=mod&project=AANobbMI&tab=changelog"],
  ["discover: project links", "/#/mods?type=mod&project=AANobbMI&tab=links"],
  ["discover: modpack", "/#/mods?project=1KVo5zza"],
  ["discover: CurseForge modpack", "/#/mods?source=curseforge&project=925200&from=cf"],
  ["host", "/#/host"],
  ["host: new", "/#/host/new"],
  ["wardrobe", "/#/wardrobe"],
  ["wardrobe: community", "/#/wardrobe?tab=community"],
  ["wardrobe: Minecraft capes", "/?msa#/wardrobe?tab=cosmetics"],
  ["skin editor", "/#/wardrobe/new"],
  ["store", "/#/store"],
  ["store: item", "/#/store/item/cape-aurora"],
  ["wardrobe: cosmetics", "/#/wardrobe?tab=cosmetics"],
  ["settings", "/#/settings"],
  ["settings: accounts", "/#/settings?category=accounts"],
  ["settings: friends", "/#/settings?category=friends"],
  ["settings: game", "/#/settings?category=game"],
  ["settings: modpacks", "/#/settings?category=modpacks"],
  ["settings: storage", "/#/settings?category=storage"],
  ["settings: help", "/#/settings?category=help"],
  ["settings: deep link", "/#/settings?setting=java"],
  // The Friends sheet (components/friends), over Play: the list, a chat, the offline note.
  ["friends", "/?friends#/"],
  ["friends: chat", "/?friends=Rook#/"],
  ["friends: offline account", "/?offline&friends#/"],
];

for (const scheme of ["dark", "light"] as const) {
  for (const [label, path] of ROUTES) {
    test(`${label} (${scheme})`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
      // Settings → Appearance on "System", so the emulated scheme picks the theme.
      await page.addInitScript(() => localStorage.setItem("swoop-theme", "system"));
      await page.goto(path);
      await settle(page);
      const results = await (await axe(page))
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"])
        // Base UI's focus guards: they move focus on at once, and only Safari gets a role on them.
        .exclude("[data-base-ui-focus-guard]")
        .analyze();
      const serious = results.violations.filter(
        (v) => v.impact === "serious" || v.impact === "critical",
      );
      for (const v of results.violations) {
        console.log(
          `[${scheme}] ${label}: ${v.impact} ${v.id} (${v.nodes.length}) ${v.nodes
            .slice(0, 3)
            .map((n) => n.target.join(" "))
            .join(" | ")}`,
        );
      }
      expect(serious.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
    });
  }
}
