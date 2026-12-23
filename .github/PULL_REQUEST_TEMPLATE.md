## What and why

## How it was tested

- [ ] `cargo fmt`, `cargo clippy --workspace --all-targets -- -D warnings`, `cargo test --workspace`
- [ ] `pnpm --dir web check` and `pnpm --dir web test` (if `web/` changed)
- [ ] `./gradlew build` in `mods/` and `scripts/sync-mods.sh` (if `mods/` changed)
- [ ] Commits follow [Conventional Commits](https://www.conventionalcommits.org) and are signed off (`git commit -s`)
- [ ] CHANGELOG updated for anything a player would notice
