import { describe, expect, it } from "vitest";
import { checkJvmArgs, formatJvmArgs, parseJvmArgs } from "./jvm-args";

describe("parseJvmArgs", () => {
  it("splits on spaces", () => {
    expect(parseJvmArgs("  -Xss2M   -Dfoo=bar ")).toEqual(["-Xss2M", "-Dfoo=bar"]);
  });
  it("keeps quoted spaces", () => {
    expect(parseJvmArgs(`-Dname="Swoop Client" -Da='b c'`)).toEqual([
      "-Dname=Swoop Client",
      "-Da=b c",
    ]);
  });
  it("round-trips through formatJvmArgs", () => {
    const args = ["-Dname=Swoop Client", "-Xss2M"];
    expect(parseJvmArgs(formatJvmArgs(args))).toEqual(args);
  });
  it("is empty for blank input", () => {
    expect(parseJvmArgs("   ")).toEqual([]);
  });
});

describe("checkJvmArgs", () => {
  it("passes ordinary flags", () => {
    expect(checkJvmArgs(["-Xss2M", "-Dfoo=bar"])).toEqual({ errors: [], warnings: [] });
  });
  it("refuses two garbage collectors", () => {
    expect(checkJvmArgs(["-XX:+UseG1GC", "-XX:+UseZGC"]).errors).toHaveLength(1);
  });
  it("notes one garbage collector replaces Swoop's", () => {
    const r = checkJvmArgs(["-XX:+UseZGC"]);
    expect(r.errors).toEqual([]);
    expect(r.warnings[0]).toContain("ZGC");
  });
  it("refuses things that aren't flags and classpath changes", () => {
    expect(checkJvmArgs(["Xmx4G"]).errors).toHaveLength(1);
    expect(checkJvmArgs(["-cp", "-x"]).errors.length).toBeGreaterThan(0);
  });
  it("warns that -Xmx replaces the slider", () => {
    expect(checkJvmArgs(["-Xmx8G"]).warnings).toHaveLength(1);
  });
});
