import { QueryClient } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { arrived, waitFor } from "./buy";
import type { LockerView } from "./cosmetics";
import { FIXTURE_CATALOG } from "./fake/cosmetics";

const answers = vi.hoisted(() => ({ next: [] as (() => unknown)[] }));
vi.mock("./swoop", () => ({
  inDesktop: true,
  call: async () => (answers.next.length > 1 ? answers.next.shift() : answers.next[0])?.(),
}));

const locker = (extra: Partial<LockerView> = {}): LockerView => ({
  microsoft: true,
  signed_in: true,
  coins: 100,
  owned: [],
  equipped: {},
  player: "Steve",
  uuid: "a".repeat(32),
  ...extra,
});
const [cape] = FIXTURE_CATALOG.items;
const [pack] = FIXTURE_CATALOG.coinPacks;
if (!cape || !pack) throw new Error("the fixture has no items");

describe("arrived", () => {
  it("knows when the item or the Coins are there", () => {
    expect(arrived({ item: cape }, locker(), locker())).toBe(false);
    expect(arrived({ item: cape }, locker(), locker({ owned: [cape.id] }))).toBe(true);
    expect(arrived({ pack }, locker(), locker())).toBe(false);
    expect(arrived({ pack }, locker(), locker({ coins: 600 }))).toBe(true);
  });

  it("isn't fooled by switching to an account that owns it", () => {
    const other = locker({ uuid: "b".repeat(32), owned: [cape.id], coins: 9000 });
    expect(arrived({ item: cape }, locker(), other)).toBe(false);
    expect(arrived({ pack }, locker(), other)).toBe(false);
  });
});

describe("waitFor", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());
  const time = { every: 1000, during: 10_000 };

  it("keeps asking through a dropped connection until it's paid for", async () => {
    const client = new QueryClient();
    answers.next = [
      () => locker(),
      () => {
        throw new Error("offline");
      },
      () => locker({ owned: [cape.id] }),
    ];
    const got = waitFor(client, { item: cape }, locker(), time);
    expect(client.getQueryData(["cosmetics", "waiting"])).toEqual([cape.id]);
    // A second click on Buy doesn't start a second wait.
    expect(await waitFor(client, { item: cape }, locker(), time)).toBe(false);
    await vi.advanceTimersByTimeAsync(3000);
    expect(await got).toBe(true);
    expect(client.getQueryData(["cosmetics", "waiting"])).toEqual([]);
  });

  it("gives up after a while, and when the account changes", async () => {
    const client = new QueryClient();
    answers.next = [() => locker()];
    const never = waitFor(client, { item: cape }, locker(), time);
    await vi.advanceTimersByTimeAsync(11_000);
    expect(await never).toBe(false);
    answers.next = [() => locker({ uuid: "b".repeat(32), owned: [cape.id] })];
    const switched = waitFor(client, { item: cape }, locker(), time);
    await vi.advanceTimersByTimeAsync(1000);
    expect(await switched).toBe(false);
  });
});
