import { describe, expect, it } from "vitest";
import { inviteLink, serverVersionFor } from "./raptr";

describe("invite links", () => {
  it("carries the modpack when there is one", () => {
    expect(inviteLink("joe.playit.gg:4821", "AbC123xy")).toBe(
      "swoop://join/joe.playit.gg:4821?pack=modrinth:AbC123xy",
    );
    expect(inviteLink("192.168.1.5:25565")).toBe("swoop://join/192.168.1.5:25565");
  });
});

describe("server versions for an instance", () => {
  const paper = ["1.21.4", "1.21.1", "1.20.1", "1.12.2", "1.8.8", "1.8"];
  it("prefers the exact version", () => {
    expect(serverVersionFor("1.21.1", paper)).toBe("1.21.1");
  });
  it("joins 1.8.x clients to the newest 1.8 server (one protocol)", () => {
    expect(serverVersionFor("1.8.9", paper)).toBe("1.8.8");
  });
  it("doesn't guess across protocol changes", () => {
    expect(serverVersionFor("1.21.3", paper)).toBeNull();
    expect(serverVersionFor("1.7.10", paper)).toBeNull();
  });
});
