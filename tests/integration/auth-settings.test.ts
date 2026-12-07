import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { createClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";
import { AuthSettingsUnavailableError, signInOptions } from "@/lib/auth-settings";
import { stack } from "../support/stack";

describe("email sign-in follows the auth server's own switch (AC-2)", () => {
  it("is off locally, and the auth server refuses a magic link", async () => {
    const { url, publishableKey } = stack();
    expect(await signInOptions(url, publishableKey)).toEqual({ google: false, email: false });

    const client = createClient(url, publishableKey, { auth: { persistSession: false } });
    const { error } = await client.auth.signInWithOtp({ email: "nobody@example.test" });
    expect(error).not.toBeNull();
  });

  it("reports email sign-in when the auth server has it on", async () => {
    // Stands in for an auth server whose email switch is on; locally it's off.
    const server = createServer((_req, res) => {
      res.setHeader("Content-Type", "application/json");
      res.end(JSON.stringify({ external: { email: true, google: true, github: false } }));
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const { port } = server.address() as AddressInfo;
    try {
      expect(await signInOptions(`http://127.0.0.1:${port}`, "key")).toEqual({
        google: true,
        email: true,
      });
    } finally {
      server.close();
    }
  });
});

describe("sign-in settings when the auth server is down (§6)", () => {
  it("reports unavailable for no answer and for an error status, but not for a changed shape", async () => {
    await expect(signInOptions("http://127.0.0.1:9", "key")).rejects.toBeInstanceOf(
      AuthSettingsUnavailableError,
    );

    const reply = (status: number, body: unknown) =>
      createServer((_req, res) => {
        res.statusCode = status;
        res.end(JSON.stringify(body));
      });
    for (const [server, expected] of [
      [reply(503, {}), AuthSettingsUnavailableError],
      [reply(200, { unexpected: true }), Error],
    ] as const) {
      await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
      const { port } = server.address() as AddressInfo;
      try {
        const failure = await signInOptions(`http://127.0.0.1:${port}`, "key").catch((e: unknown) => e);
        expect(failure).toBeInstanceOf(expected);
        if (expected === Error) expect(failure).not.toBeInstanceOf(AuthSettingsUnavailableError);
      } finally {
        server.close();
      }
    }
  });
});
