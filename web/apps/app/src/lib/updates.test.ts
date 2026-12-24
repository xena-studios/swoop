import { describe, expect, it } from "vitest";
import { bannerFor, checkedAgo, statusLine, type UpdateStatus } from "./updates";

const base: UpdateStatus = {
  supported: true,
  channel: "stable",
  currentVersion: "0.1.0",
  lastChecked: null,
  checking: false,
  available: null,
  ready: false,
  restartPending: false,
  waitingForGame: false,
  error: null,
  releases: "https://github.com/xena-studios/swoop/releases",
};
const available = { version: "0.2.0", current: "0.1.0", notes: null, date: null };

describe("checkedAgo", () => {
  it("reads naturally", () => {
    expect(checkedAgo(null)).toBe("Not checked yet");
    expect(checkedAgo(1000, 1030)).toBe("Checked just now");
    expect(checkedAgo(1000, 1000 + 60)).toBe("Checked 1 minute ago");
    expect(checkedAgo(1000, 1000 + 5 * 60)).toBe("Checked 5 minutes ago");
    expect(checkedAgo(1000, 1000 + 3 * 3600)).toBe("Checked 3 hours ago");
    expect(checkedAgo(1000, 1000 + 2 * 86400)).toBe("Checked 2 days ago");
  });
});

describe("statusLine", () => {
  it("covers each state", () => {
    expect(statusLine({ ...base, supported: false })).toMatch(/can't update itself/);
    expect(statusLine(base)).toBe("Swoop 0.1.0 is the newest version.");
    expect(statusLine({ ...base, checking: true })).toBe("Checking for updates…");
    expect(statusLine({ ...base, error: "Couldn't check for updates: offline" })).toMatch(
      /offline/,
    );
    expect(statusLine({ ...base, available })).toBe("Downloading Swoop 0.2.0…");
    expect(statusLine({ ...base, available, ready: true })).toBe(
      "Swoop 0.2.0 is ready to install.",
    );
    expect(statusLine({ ...base, available, waitingForGame: true })).toBe(
      `Swoop ${available.version} downloads when you close the game.`,
    );
    expect(statusLine({ ...base, available, ready: true, restartPending: true })).toBe(
      "Swoop 0.2.0 installs when you close the game.",
    );
  });
});

describe("bannerFor", () => {
  it("only shows once an update is downloaded", () => {
    expect(bannerFor(undefined)).toBeNull();
    expect(bannerFor(base)).toBeNull();
    expect(bannerFor({ ...base, available })).toBeNull();
    expect(bannerFor({ ...base, available, ready: true, supported: false })).toBeNull();
    expect(bannerFor({ ...base, available, ready: true })?.detail).toBe("Installs when you quit.");
  });

  it("says it waits for the game while one runs", () => {
    expect(bannerFor({ ...base, available, ready: true, restartPending: true })?.detail).toBe(
      "Installs when you close the game.",
    );
  });
});
