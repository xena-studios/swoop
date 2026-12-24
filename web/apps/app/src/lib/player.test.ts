import { describe, expect, it } from "vitest";
import { playerOf } from "./player";
import type { AccountsView } from "./swoop";

const view: AccountsView = {
  offline_name: "Steve",
  active_account: null,
  accounts: [{ name: "Alex", uuid: "u1" }],
  can_play_offline: true,
};

describe("playerOf", () => {
  it("is the active account, whatever its case", () => {
    expect(playerOf({ ...view, active_account: "alex" })).toMatchObject({
      name: "Alex",
      kind: "microsoft",
      uuid: "u1",
    });
  });
  it("is the offline name when offline play is allowed", () => {
    expect(playerOf(view)).toMatchObject({ name: "Steve", kind: "offline" });
  });
  it("never shows the offline name when it can't be played with", () => {
    expect(playerOf({ ...view, accounts: [], can_play_offline: false })).toEqual({
      name: "Not signed in",
      kind: "signed-out",
      label: "Sign in to play",
    });
  });
  it("isn't known before the accounts load", () => {
    expect(playerOf(undefined)).toBeNull();
  });
});
