import { applyD1Migrations } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { installMojang } from "./mojang.ts";

await applyD1Migrations(env.DB, env.TEST_MIGRATIONS);
installMojang();
