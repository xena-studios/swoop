import { describe, expect, it } from "vitest";
import { confirmDetail } from "./swoop";

const asked =
  "CONFIRM_COMMANDS: play.example.net runs commands of its own when it starts or stops.";

describe("the commands approval carries on with what asked", () => {
  it("keeps a play's server", () => {
    expect(confirmDetail("play", { name: "Survival", server: "mc.example.net" }, asked)).toEqual({
      name: "Survival",
      server: "mc.example.net",
      join: null,
    });
  });

  it("joins again after a join, with the instance join_server picked", () => {
    expect(
      confirmDetail(
        "join_server",
        { address: "play.example.net", pack: null, confirmedPack: "abc", fromLink: true },
        asked,
      ),
    ).toEqual({
      name: "play.example.net",
      server: "play.example.net",
      join: {
        address: "play.example.net",
        pack: null,
        confirmedPack: "abc",
        fromLink: true,
      },
    });
  });

  it("leaves other commands alone", () => {
    expect(confirmDetail("stop", { name: "x" }, asked)).toBeNull();
  });
});
