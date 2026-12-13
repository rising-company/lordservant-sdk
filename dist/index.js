/**
 * @lordservant/sdk: a small typed client for the Lord Servant API
 * (https://lordservant.org/developers) and a checker for its webhooks. No dependencies; it
 * runs wherever fetch and Web Crypto do (Node 18+, Deno, Bun, browsers,
 * Workers). The API's full description is at /api/v1/openapi.json.
 *
 *   const ls = createClient({ organization: "grace", key: process.env.LS_KEY });
 *   const { events } = await ls.events();
 */
/** A problem the API answered (application/problem+json): its HTTP status and title. */
export class LordServantError extends Error {
    status;
    title;
    constructor(status, title) {
        super(`Lord Servant API: ${status} ${title}`);
        this.status = status;
        this.title = title;
        this.name = "LordServantError";
    }
}
const SLUG = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
export function createClient(opts) {
    if (!SLUG.test(opts.organization))
        throw new Error(`Not an organization address: "${opts.organization}"`);
    const base = `https://${opts.organization}.${opts.rootDomain ?? "lordservant.org"}`;
    const doFetch = opts.fetch ?? globalThis.fetch;
    async function get(path, keyed) {
        if (keyed && !opts.key)
            throw new Error("This read needs an API key: createClient({ organization, key })");
        const res = await doFetch(`${base}${path}`, { headers: { accept: "application/json", ...(keyed && { authorization: `Bearer ${opts.key}` }) } });
        if (!res.ok) {
            const p = (await res.json().catch(() => null));
            throw new LordServantError(res.status, p?.title ?? res.statusText);
        }
        return (await res.json());
    }
    const day = (date) => {
        if (!ISO_DATE.test(date))
            throw new Error(`Not a date (YYYY-MM-DD): "${date}"`);
        return date;
    };
    // Async so that a bad date rejects rather than throws, like every other failure.
    const bulletin = async (keyed, date) => {
        const path = `/api/v1${keyed ? "" : "/public"}/bulletin`;
        return date === undefined ? get(path, keyed) : get(`${path}/${day(date)}`, keyed);
    };
    return {
        /** What this key may do. */
        key: () => get("/api/v1/key", true),
        events: () => get("/api/v1/events", true),
        /** Published bulletins, or one (every block) with a date. */
        bulletin: ((date) => bulletin(true, date)),
        sermons: () => get("/api/v1/sermons", true),
        school: () => get("/api/v1/school", true),
        /** Approved songs. Never lyrics. */
        worship: () => get("/api/v1/worship", true),
        /** The catalogue. Never who has a book. */
        library: () => get("/api/v1/library", true),
        missions: () => get("/api/v1/missions", true),
        /** Listed adults, with only what each shares with everyone. */
        directory: () => get("/api/v1/directory", true),
        /** No key needed. */
        public: {
            organization: () => get("/api/v1/public/organization", false),
            bulletin: ((date) => bulletin(false, date)),
            events: () => get("/api/v1/public/events", false),
            missions: () => get("/api/v1/public/missions", false),
        },
    };
}
const MAX_SKEW_MS = 5 * 60_000;
/**
 * Check a webhook delivery: its signature (HMAC-SHA256 of
 * x-ls-timestamp + "." + the raw body, with the webhook's secret) and that it
 * is no more than five minutes old. Pass the raw body as received, before any
 * JSON parsing. Returns the event, or throws.
 */
export async function verifyWebhook(args) {
    const header = (name) => (args.headers instanceof Headers ? args.headers.get(name) : args.headers[name]) ?? null;
    const ts = header("x-ls-timestamp");
    const sig = header("x-ls-signature");
    if (!ts || !sig)
        throw new Error("Webhook: missing x-ls-timestamp or x-ls-signature");
    const at = Number(ts);
    if (!Number.isFinite(at) || Math.abs((args.now ?? Date.now()) - at) > MAX_SKEW_MS)
        throw new Error("Webhook: too old (or the clocks disagree)");
    const enc = new TextEncoder();
    const key = await crypto.subtle.importKey("raw", enc.encode(args.secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
    const mac = new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode(`${ts}.${args.body}`)));
    const want = [...mac].map((b) => b.toString(16).padStart(2, "0")).join("");
    let diff = want.length ^ sig.length;
    for (let i = 0; i < want.length; i++)
        diff |= want.charCodeAt(i) ^ (sig.charCodeAt(i) || 0);
    if (diff !== 0)
        throw new Error("Webhook: bad signature");
    return JSON.parse(args.body);
}
