import { describe, expect, it } from "vitest";
import { LordServantError, createClient, verifyWebhook } from "../src/index";

/** @lordservant/sdk: the API's reads, typed, and webhook checks. */
type Call = { url: string; auth: string | null };
function fake(status: number, body: unknown) {
  const calls: Call[] = [];
  const fetch = async (url: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: String(url), auth: new Headers(init?.headers).get("authorization") });
    const json = status >= 400 ? { type: "about:blank", title: "Forbidden", status } : body;
    return new Response(JSON.stringify(json), { status, headers: { "content-type": status >= 400 ? "application/problem+json" : "application/json" } });
  };
  return { calls, fetch };
}

describe("createClient", () => {
  it("reads keyed endpoints on the organization's host with the key", async () => {
    const f = fake(200, { events: [], timezone: "America/New_York" });
    const ls = createClient({ organization: "grace", key: "ls_" + "a".repeat(40), fetch: f.fetch });
    expect(await ls.events()).toEqual({ events: [], timezone: "America/New_York" });
    await ls.bulletin("2026-12-13");
    await ls.bulletin();
    for (const m of ["sermons", "school", "worship", "library", "missions", "directory", "key"] as const) await ls[m]();
    expect(f.calls.map((c) => c.url)).toEqual([
      "https://grace.lordservant.org/api/v1/events", "https://grace.lordservant.org/api/v1/bulletin/2026-12-13", "https://grace.lordservant.org/api/v1/bulletin",
      ...["sermons", "school", "worship", "library", "missions", "directory", "key"].map((m) => `https://grace.lordservant.org/api/v1/${m}`),
    ]);
    expect(new Set(f.calls.map((c) => c.auth))).toEqual(new Set(["Bearer ls_" + "a".repeat(40)]));
  });

  it("reads the public endpoints with no key, and can point at another root domain", async () => {
    const f = fake(200, {});
    const ls = createClient({ organization: "demo", rootDomain: "example.test", fetch: f.fetch });
    await ls.public.organization();
    await ls.public.bulletin();
    await ls.public.bulletin("2026-12-13");
    await ls.public.events();
    await ls.public.missions();
    expect(f.calls.map((c) => c.url.replace("https://demo.example.test", ""))).toEqual([
      "/api/v1/public/organization", "/api/v1/public/bulletin", "/api/v1/public/bulletin/2026-12-13", "/api/v1/public/events", "/api/v1/public/missions",
    ]);
    expect(f.calls.every((c) => c.auth === null)).toBe(true);
  });

  it("throws LordServantError with the status and title of a problem", async () => {
    const ls = createClient({ organization: "grace", key: "ls_" + "a".repeat(40), fetch: fake(403, null).fetch });
    const err = await ls.directory().catch((e) => e);
    expect(err).toBeInstanceOf(LordServantError);
    expect(err).toMatchObject({ status: 403, title: "Forbidden" });
  });

  it("refuses a keyed read without a key, a bad date and a bad organization, before any request", async () => {
    const f = fake(200, {});
    await expect(createClient({ organization: "grace", fetch: f.fetch }).events()).rejects.toThrow(/key/);
    await expect(createClient({ organization: "grace", key: "ls_x", fetch: f.fetch }).bulletin("Dec 13")).rejects.toThrow(/date/);
    expect(() => createClient({ organization: "Grace Church" })).toThrow(/organization/);
    expect(f.calls).toEqual([]);
  });
});

async function sign(body: string, secret: string, ts: number) {
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(`${ts}.${body}`));
  return [...new Uint8Array(mac)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

describe("verifyWebhook", () => {
  const secret = "whsec_" + "b".repeat(40);
  const body = JSON.stringify({ id: "bulletin.issue.published:grace:2026-12-13:1", type: "bulletin.issue.published", organization: "grace", createdAt: "2026-12-11T15:00:00.000Z", data: { date: "2026-12-13" } });
  const now = 1_797_001_200_000;

  it("returns the event for a delivery signed with the secret", async () => {
    const headers = { "x-ls-timestamp": String(now), "x-ls-signature": await sign(body, secret, now) };
    expect(await verifyWebhook({ body, headers, secret, now })).toMatchObject({ type: "bulletin.issue.published", organization: "grace" });
    expect(await verifyWebhook({ body, headers: new Headers(headers), secret, now })).toMatchObject({ type: "bulletin.issue.published" });
  });

  it("refuses a wrong signature, a changed body, an old timestamp and missing headers", async () => {
    const good = await sign(body, secret, now);
    await expect(verifyWebhook({ body, headers: { "x-ls-timestamp": String(now), "x-ls-signature": await sign(body, "whsec_other", now) }, secret, now })).rejects.toThrow(/signature/);
    await expect(verifyWebhook({ body: body.replace("grace", "other"), headers: { "x-ls-timestamp": String(now), "x-ls-signature": good }, secret, now })).rejects.toThrow(/signature/);
    await expect(verifyWebhook({ body, headers: { "x-ls-timestamp": String(now), "x-ls-signature": good }, secret, now: now + 6 * 60_000 })).rejects.toThrow(/old/);
    await expect(verifyWebhook({ body, headers: {}, secret, now })).rejects.toThrow(/missing/);
  });
});
