import { describe, expect, it } from "vitest";
import { explain, signInProblem } from "./errors";

describe("explain", () => {
  it("turns common failures into one sentence with a fix", () => {
    expect(explain("Failed to verify username! (not authenticated)")).toEqual({
      text: "This server needs a Microsoft account.",
      fix: { label: "Sign in", to: "/settings?setting=account" },
    });
    expect(
      explain(
        "sign in first with the Microsoft account that owns Minecraft: Java Edition; after that you can play offline too",
      ).fix,
    ).toEqual({ label: "Sign in", to: "/settings?setting=account" });
    expect(explain("error sending request for url (https://piston-meta.mojang.com)").text).toMatch(
      /couldn't reach the internet/,
    );
    expect(explain("Java 21 not found at /x/bin/java").fix?.to).toBe("/settings?setting=java");
  });
  it("keeps messages it doesn't know", () => {
    expect(explain("Something else")).toEqual({ text: "Something else" });
  });
});

describe("signInProblem", () => {
  it("tells the common sign-in failures apart", () => {
    const title = (m: string) => signInProblem(m).title;
    expect(title("Microsoft login failed: the login code expired; run login again")).toBe(
      "The code expired",
    );
    expect(title("error sending request for url (https://login.microsoftonline.com/x)")).toBe(
      "Couldn't reach Microsoft",
    );
    expect(
      title("This Azure app ID isn't approved for Minecraft yet (Mojang app review pending)"),
    ).toBe("Microsoft sign-in isn't available yet");
    expect(title("Microsoft login failed: sign-in was declined")).toBe("Sign-in was declined");
    expect(title("this Microsoft account doesn't own Minecraft: Java Edition")).toBe(
      "This account doesn't own Minecraft",
    );
    expect(title("something odd")).toBe("Couldn't sign in");
  });
});
