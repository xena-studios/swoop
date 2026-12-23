import { expect, it } from "vitest";
import { host, raptr } from "./raptr";

it("talks to the fake engine in a browser", async () => {
  await host.ensure();
  const servers = await raptr.call("list_servers");
  expect(servers.some((s) => s.game === "Minecraft: Java Edition")).toBe(true);
  const smp = servers.find((s) => s.game === "Minecraft: Java Edition");
  const status = await raptr.call("server_status", { id: smp?.id ?? "" });
  expect(status.id).toBe(smp?.id);
}, 20_000);
