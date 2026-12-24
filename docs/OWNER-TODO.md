# What's left for the owner

Everything below needs an account, a decision, or a person at a machine. The code side of each is
ready; the details are in `docs/RELEASING.md`. In rough order; sections 1 to 9 block 0.1.

## 1. The GitHub repo (done 2026-12-23)

`xena-studios/swoop` is public, set up as Raptr's is: squash merges only, the same rulesets,
labels, discussions, private vulnerability reporting, and `main` as the only long-lived
branch. It starts from one commit. Never `git push --all` or `--mirror`: they would publish
local checkpoints and agent branches.

`RAPTR_REF` is `fa17ade670ac5e55098674571d987fdf15beb88d`
([Raptr #167](https://github.com/xena-studios/raptr/pull/167)). Update it on purpose for each
Raptr change Swoop should ship, and re-run `scripts/sync-raptr-protocol.sh` against that
commit.

## 2. Repo settings that wait on something

- Variables `SWOOP_UPDATER_PUBKEY` (section 5) and `SWOOP_MSA_CLIENT_ID` (section 7).
- The [Renovate app](https://github.com/apps/renovate): check that it covers this repo.

## 3. CI

If the checked-in jar check fails only because CI's JDK compiles differently from your
machine, run `scripts/sync-mods.sh` on the same JDK (Temurin 21 and 25) and commit.

## 4. The `release` environment

The environment exists, with the owner as its required reviewer and deployments limited to
`v*` tags. It has no secrets yet: all the signing secrets (sections 5 and 6) go here rather than
as repository secrets. Only the release workflow's `desktop` job uses this environment, and
only for a signed run (a `v*` tag, or "signed" ticked on a manual run from a `v*` tag), so no
other job or branch run can read them.

A manual run of the release workflow is a dry run: it builds and checks everything with a
throwaway updater key and needs no approval. A release fails without the updater key
(section 5), so set it up before the first tag.

## 5. Updater key

Generate it **outside the repo**:

```sh
mkdir -p ~/.tauri
pnpm --dir web exec tauri signer generate -w ~/.tauri/swoop-updater.key
```

Put the private key (`~/.tauri/swoop-updater.key`) and its password in the `release`
environment secrets `TAURI_SIGNING_PRIVATE_KEY` and `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`, and
the public key (`~/.tauri/swoop-updater.key.pub`) in the variable `SWOOP_UPDATER_PUBKEY`.
Keep an offline copy of the private key and password: losing them means installed copies can't
update. Never put the key in the repo (`.gitignore` ignores `*.key`, but don't rely on it).

## 6. Code signing

- **macOS:** Apple Developer ID Application certificate + notarisation (Xena Studios team):
  `APPLE_CERTIFICATE`, `APPLE_CERTIFICATE_PASSWORD`, `APPLE_SIGNING_IDENTITY`, `APPLE_ID`,
  `APPLE_PASSWORD`, `APPLE_TEAM_ID` in the `release` environment.
- **Windows:** Azure Trusted Signing (preferred, as Raptr: `AZURE_TENANT_ID`,
  `AZURE_CLIENT_ID`, `AZURE_CLIENT_SECRET` secrets and the `AZURE_SIGNING_*` variables) or a
  code-signing certificate (`WINDOWS_CERTIFICATE`, `WINDOWS_CERTIFICATE_PASSWORD`).

## 7. Microsoft sign-in

Waiting on Mojang's approval of the Azure app (https://aka.ms/mce-reviewappid). When approved, set
`SWOOP_MSA_CLIENT_ID` and test: sign in, join an online-mode server, change skin and cape.

## 8. Web: domain, site and API (live since 2026-12-23)

- **swoopclient.com** serves the `swoop-site` Worker. Every other subdomain, except
  `api.swoopclient.com`, redirects to it. To update it: `pnpm --filter @swoop/site build`, then
  `pnpm --dir web/apps/api exec wrangler deploy --config ../site/wrangler.jsonc`.
- **api.swoopclient.com** serves the `swoop-api` Worker, with the `swoop-api` D1 database and the
  `swoop-skins` R2 bucket. To update it: apply new migrations, then deploy
  (`docs/swoop-api.md`, "Deploying").

Before the launcher is out, in this order, from the repo's root:

1. `pnpm --dir web --filter @swoop/api exec wrangler d1 migrations apply swoop-api --remote`
   (applies `0004_privacy_moderation.sql`; the API that's live keeps working).
2. `pnpm --dir web --filter @swoop/api exec wrangler deploy`. This also drops the old, empty
   `ADMIN_UUIDS` var, and from here nobody can share skins until step 3.
3. `pnpm --dir web --filter @swoop/api exec wrangler secret put ADMIN_UUIDS`, and paste your
   moderators' Minecraft UUIDs, separated by commas. It's a secret, so later deploys leave it
   alone. Then sign in to Swoop as one of them and check that sharing a skin works.
4. Build and deploy the site, as above: its privacy page and content rules describe the API as it
   is after step 2.

Then, by hand:

- **Moderate.** Look at `GET /v1/admin/review` often (skins hidden by reports), and answer
  support@swoopclient.com: removals, message abuse, account deletions. The calls are in
  `docs/swoop-api.md`, "Limits and moderation"; there's no page for them yet.
- **Have a lawyer read** `swoopclient.com/legal/privacy/` and `/legal/rules/`. They describe what
  the code does and promise nothing beyond it. To settle: who the controller is and the address to
  give; the legal basis for each kind of data; children (Minecraft players are often under 13 or
  16: consent, age checks); the rights to name for the EU, UK and California and how fast to
  answer; transfers outside the EU and the agreement with Cloudflare; how long to keep bans, the
  audit log and Worker logs; duties for user content (reports, appeals, a contact under the EU's
  Digital Services Act, copyright takedowns).
- **Before the store opens:** decide with the lawyer what deleting an account does to bought
  cosmetics (today they go too, without a refund), and add Tebex to the privacy page.

## 9. CurseForge API key

Players never need a key: the launcher reaches CurseForge through Swoop's API
(`/v1/curseforge`, docs/swoop-api.md "CurseForge"), which adds Swoop's key on the server.

1. Apply for a key at https://console.curseforge.com (Prism and ATLauncher have one each).
2. Store it as a Worker secret:
   `pnpm --filter @swoop/api exec wrangler secret put CURSEFORGE_API_KEY` and paste the key.
   Nothing else to create: the per-address rate limiter comes from `wrangler.jsonc` on deploy.
3. Check it: `curl -i "https://api.swoopclient.com/v1/curseforge/mods/search?gameId=432&pageSize=1"`
   should answer 200 with `x-swoop-cache: miss`, then `hit` the second time. Without the secret
   it answers 503 and the launcher falls back.
4. Optional fallback: also put the key in the secret `SWOOP_CURSEFORGE_KEY`. Release builds
   then carry it (`option_env!`) and use it only when the proxy can't be reached or answers 503.
   Leave it unset to keep the key out of the app entirely.

Until one of these is done, Discover and New instance say CurseForge isn't available in Swoop
yet; players can enter their own key (Settings → Modpacks, with advanced options on), and
CurseForge zips still install (their mods are listed for the player to download). Locally:
`wrangler dev` with the key in `web/apps/api/.dev.vars` (ignored by git), then run the app with
`SWOOP_API_URL=http://localhost:8787`.

## 10. Things only a person can check

- The manual test matrix in `docs/RELEASE-0.1.md` on every platform it lists.
- Windows 10/11 and a real Linux desktop (GPU, sound, Wayland), Intel Mac.
- Drag-and-drop into the app; playit.gg linking in Host.
- A real VoiceOver/NVDA pass (docs/a11y.md).

## 11. Release candidate and beta (M4)

Write `docs/releases/v0.1.0-rc.1.md` (docs/releases/README.md), tag `v0.1.0-rc.1` once CI is
green with signing, approve the `release` environment, share with a closed group (Discord
channel, "Report a problem" in the app), ship fixes as rc.2+ through the updater, two weeks
with no open crash or data-loss bug, then `v0.1.0`.

## 12. Optional

- Modrinth account/token to publish the Swoop mod and the Swoop modpack (`scripts/build-swoop-packs.sh`
  builds them; nothing is published yet).
- Pinning the modpacks' mod versions: releases record what they resolved to
  (`modpack-versions.json`), but true pinning needs a change to the pack builder (a lock file
  of Modrinth version IDs).
- Decide whether a separate legacy resource-pack zip for 1.13–1.19.4 is worth it (0.1.x).
