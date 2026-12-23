import { createElement } from "react";
import { describe, expect, it } from "vitest";
import { toastTimeout } from "./toast";

describe("toastTimeout", () => {
  it("lets confirmations go after a few seconds", () => {
    expect(toastTimeout("success", "Moved")).toBe(4000);
  });
  it("keeps plain errors up longer", () => {
    expect(toastTimeout("error")).toBeGreaterThanOrEqual(10_000);
    expect(toastTimeout("error", "disk full")).toBeGreaterThanOrEqual(10_000);
  });
  it("keeps errors with buttons in them until they're dismissed", () => {
    expect(toastTimeout("error", createElement("a", { href: "#/settings" }, "Sign in"))).toBe(0);
  });
});
