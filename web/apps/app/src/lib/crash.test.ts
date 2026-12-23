import { describe, expect, it } from "vitest";
import { fileLabel, reportFile } from "./crash";

describe("reportFile", () => {
  it("names crash reports, logs and JVM crash logs", () => {
    expect(reportFile("/Users/a/Swoop/instances/PvP/crash-reports/crash-1.txt")).toBe(
      "crash-reports/crash-1.txt",
    );
    expect(reportFile("C:\\Swoop\\instances\\x\\logs\\latest.log")).toBe("logs/latest.log");
    expect(reportFile("/Swoop/instances/x/hs_err_pid4242.log")).toBe("hs_err_pid4242.log");
  });
  it("is null for anything else", () => {
    expect(reportFile(null)).toBeNull();
    expect(reportFile("/Swoop/instances/x/options.txt")).toBeNull();
    expect(reportFile("")).toBeNull();
  });
  it("labels a file by its name", () => {
    expect(fileLabel("crash-reports/crash-1.txt")).toBe("crash-1.txt");
    expect(fileLabel("hs_err_pid1.log")).toBe("hs_err_pid1.log");
  });
});
