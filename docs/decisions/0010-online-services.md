# 0010: Online services without Mojang tokens

Status: accepted (2026-12-17)

## Context
The skin gallery, friends and presence need accounts. Swoop shouldn't hold a password,
and its servers should never see a player's Minecraft token.

## Decision
- The API (`web/apps/api`, api.swoopclient.com) runs on Cloudflare Workers with Hono, D1
  and R2, as Raptr Cloud.
- Signing in uses Mojang's own server check: the app joins a one-off server id with
  Mojang, and the API asks Mojang whether that player joined. The API never receives the
  player's token.
- The app keeps Swoop's session token in the OS keychain, in Rust; the web view never
  holds it.
- CurseForge goes through the API too, so its key stays server-side.

## Consequences
Offline accounts can play but can't sign in to Swoop's services. Deploying the API is a
step only the owner can take (docs/OWNER-TODO.md).
