# Security

## Reporting a vulnerability

Please report vulnerabilities privately, never in a public issue, discussion or pull
request. Either:

- use GitHub's private reporting: [Report a vulnerability](https://github.com/xena-studios/swoop/security/advisories/new)
  (Security → Advisories on this repository), or
- email [security@swoopclient.com](mailto:security@swoopclient.com).

Include what you found, how to reproduce it, which part of Swoop it affects (the
launcher, the in-game mod, the server plugin, the API at api.swoopclient.com, or
swoopclient.com) and the version (Settings → About Swoop). A proof of concept helps,
but isn't required.

## Supported versions

Swoop is at 0.x and updates itself, so fixes go into the newest release only.

| Version | Supported |
|---|---|
| The latest 0.x release of the launcher and mod | Yes |
| Older 0.x releases | No: update to the latest |
| The server plugin's latest release | Yes |
| The API at api.swoopclient.com | Yes, always the deployed version |

## What happens next

| When | What we do |
|---|---|
| Within 3 days | Acknowledge your report |
| Within 10 days | Confirm whether it's a vulnerability, how severe, and what we plan |
| Until it's fixed | Keep you updated, at least every two weeks |
| Within 90 days of the report | Release a fix, sooner for anything serious |
| After the fix is out | Publish a GitHub security advisory (with a CVE where it applies), crediting you unless you'd rather not be named |

Swoop is looked after by a small team, so these are targets, not guarantees; if one
slips we'll tell you why. Please keep the details private until the advisory is
published, or until 90 days have passed, whichever comes first.

## Safe harbour

We won't take legal action against, or ask anyone else to take action against, research
done in good faith that follows this policy. That means you:

- test only against your own installations, your own accounts and servers you run;
- don't access, change or delete other people's data, and stop and tell us if you come
  across any;
- don't degrade the service for others: no denial-of-service tests, spam or heavy
  automated scanning against api.swoopclient.com or swoopclient.com;
- give us reasonable time to fix the problem before you disclose it.

This doesn't cover anyone else's systems, such as Mojang, Microsoft, Modrinth or
CurseForge; report problems there to their owners.

## What we treat as high priority

Swoop downloads and runs Minecraft, Java and mods on your computer, signs you in with
Microsoft, and talks to the servers you join, so these come first:

- anything a server can do to a player's game or computer through the server protocol;
- downloads that aren't checked, and imports (zips, modpacks) that write outside their
  folder;
- account tokens: Microsoft and Minecraft sign-in, and Swoop's own sessions;
- the update channel and release signing;
- the API: sign-in, the skin gallery's moderation, and the CurseForge proxy.
