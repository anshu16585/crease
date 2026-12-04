import { spawnSync } from "node:child_process";
import { describe, expect, it } from "vitest";
import { stack } from "../support/stack";

function run(env: Record<string, string>) {
  return spawnSync("scripts/keep-alive.sh", [], {
    encoding: "utf8",
    // Only PATH is inherited, so the script sees no other settings.
    env: { ...env, PATH: process.env.PATH ?? "", NODE_ENV: "test" },
  });
}

describe("keep-alive read (AC-20)", () => {
  it("succeeds against a running database", () => {
    const { url, publishableKey } = stack();
    const result = run({ KEEP_ALIVE_URL: url, KEEP_ALIVE_KEY: publishableKey });
    expect(result.stdout).toContain("Keep-alive read succeeded");
    expect(result.status).toBe(0);
  });

  it("fails the job when the database can't be reached", () => {
    const result = run({ KEEP_ALIVE_URL: "http://127.0.0.1:9", KEEP_ALIVE_KEY: "key" });
    expect(result.status).not.toBe(0);
  });

  it("fails the job when it isn't configured, naming the setting", () => {
    const result = run({ KEEP_ALIVE_KEY: "key" });
    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain("KEEP_ALIVE_URL");
  });
});
