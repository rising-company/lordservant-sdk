/**
 * @lordservant/sdk: a small typed client for the Lord Servant API
 * (https://lordservant.org/developers) and a checker for its webhooks. No dependencies; it
 * runs wherever fetch and Web Crypto do (Node 18+, Deno, Bun, browsers,
 * Workers). The API's full description is at /api/v1/openapi.json.
 *
 *   const ls = createClient({ organization: "grace", key: process.env.LS_KEY });
 *   const { events } = await ls.events();
 */

export type Visibility = "public" | "members";
export type Event = {
  id: string; title: string; summary: string; place: string; visibility: Visibility;
  startsAt: string; endsAt: string; closesAt: string | null; registration: "not_yet" | "open" | "closed" | "over";
  feeCents: number; kind: "simple" | "conference";
};
export type Events = { timezone: string; events: Event[]; url?: string };
export type IssueSummary = { date: string; title: string; url: string };
export type Issue = {
  date: string; title: string; url: string;
  blocks: { type: string; visibility: string; data: Record<string, unknown> }[];
  announcements?: Record<string, unknown>[]; events?: Record<string, unknown>[];
};
export type Sermon = {
  id: string; date: string; title: string; speakerName: string; interpreterName: string; congregationName: string;
  scripture: { book: string; range: string }[]; seriesTitle: string | null; summary: string; video: { provider: string; id: string } | null;
};
export type Lesson = { date: string; title: string; teachers: string; room: string; slidesUrl: string };
export type School = {
  term: { year: number; season: string; startsOn: string; endsOn: string } | null;
  courses: { id: string; title: string; level: string; description: string; congregation: string; lessons: Lesson[] }[];
};
export type Song = { id: string; titleZh: string; titleEn: string; authors: string; key: string; themes: string[]; rights: "public_domain" | "ccli" | "ours"; ccliNumber: string };
export type Book = {
  id: string; title: string; authors: string; callNumber: string; isbn: string; language: string; publisher: string; year: number | null;
  type: string; typeZh: string; status: "on_shelf" | "out" | "overdue" | "held"; dueOn: string | null;
};
export type Field = { id: string; name: string; region: string; sensitivity: "open" | "sensitive" | "closed"; focus: string; howToPray: string; workers: number };
export type Team = {
  id: string; title: string; purpose: string; departs: string; returns: string; capacity: number; costCents: number;
  status: string; accepted: number; leaders: string[]; field: Field;
};
export type Person = {
  id: string; name: string; groups: string[]; household: { name: string; members: string[] } | null;
  contact: Partial<Record<"phone" | "email" | "address" | "birthday", string>>;
};
export type Organization = { slug: string; name: string; chineseName?: string; modules: string[]; logoUrl?: string; brandHue?: number; url: string };
export type PublicMissions = {
  regions: { region: string; focus: string[]; fields: number; workers: number }[];
  teams: { region: string; month: string; status: string; members: number }[];
};
export type KeyInfo = { name: string; organization: string; scopes: string[]; expiresAt: string };

/** A problem the API answered (application/problem+json): its HTTP status and title. */
export class LordServantError extends Error {
  constructor(readonly status: number, readonly title: string) {
    super(`Lord Servant API: ${status} ${title}`);
    this.name = "LordServantError";
  }
}

export type ClientOptions = {
  /** The organization's address: "grace" for grace.lordservant.org. */
  organization: string;
  /** An API key from Settings → API keys. Only the keyed reads need it. */
  key?: string;
  /** For testing or a self-hosted copy. */
  rootDomain?: string;
  fetch?: typeof globalThis.fetch;
};

const SLUG = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export function createClient(opts: ClientOptions) {
  if (!SLUG.test(opts.organization)) throw new Error(`Not an organization address: "${opts.organization}"`);
  const base = `https://${opts.organization}.${opts.rootDomain ?? "lordservant.org"}`;
  const doFetch = opts.fetch ?? globalThis.fetch;

  async function get<T>(path: string, keyed: boolean): Promise<T> {
    if (keyed && !opts.key) throw new Error("This read needs an API key: createClient({ organization, key })");
    const res = await doFetch(`${base}${path}`, { headers: { accept: "application/json", ...(keyed && { authorization: `Bearer ${opts.key}` }) } });
    if (!res.ok) {
      const p = (await res.json().catch(() => null)) as { title?: string } | null;
      throw new LordServantError(res.status, p?.title ?? res.statusText);
    }
    return (await res.json()) as T;
  }
  const day = (date: string) => {
    if (!ISO_DATE.test(date)) throw new Error(`Not a date (YYYY-MM-DD): "${date}"`);
    return date;
  };
  // Async so that a bad date rejects rather than throws, like every other failure.
  const bulletin = async (keyed: boolean, date?: string) => {
    const path = `/api/v1${keyed ? "" : "/public"}/bulletin`;
    return date === undefined ? get<{ issues: IssueSummary[] }>(path, keyed) : get<Issue>(`${path}/${day(date)}`, keyed);
  };

  return {
    /** What this key may do. */
    key: () => get<KeyInfo>("/api/v1/key", true),
    events: () => get<Events>("/api/v1/events", true),
    /** Published bulletins, or one (every block) with a date. */
    bulletin: ((date?: string) => bulletin(true, date)) as {
      (): Promise<{ issues: IssueSummary[] }>;
      (date: string): Promise<Issue>;
    },
    sermons: () => get<{ sermons: Sermon[] }>("/api/v1/sermons", true),
    school: () => get<School>("/api/v1/school", true),
    /** Approved songs. Never lyrics. */
    worship: () => get<{ songs: Song[] }>("/api/v1/worship", true),
    /** The catalogue. Never who has a book. */
    library: () => get<{ books: Book[] }>("/api/v1/library", true),
    missions: () => get<{ fields: Field[]; teams: Team[] }>("/api/v1/missions", true),
    /** Listed adults, with only what each shares with everyone. */
    directory: () => get<{ people: Person[] }>("/api/v1/directory", true),
    /** No key needed. */
    public: {
      organization: () => get<Organization>("/api/v1/public/organization", false),
      bulletin: ((date?: string) => bulletin(false, date)) as {
        (): Promise<{ issues: IssueSummary[] }>;
        (date: string): Promise<Issue>;
      },
      events: () => get<Events>("/api/v1/public/events", false),
      missions: () => get<PublicMissions>("/api/v1/public/missions", false),
    },
  };
}

/** A webhook delivery's body. `id` is stable: ignore one you have already handled. */
export type WebhookEvent = { id: string; type: string; organization: string; createdAt: string; data: Record<string, unknown> };

const MAX_SKEW_MS = 5 * 60_000;

/**
 * Check a webhook delivery: its signature (HMAC-SHA256 of
 * x-ls-timestamp + "." + the raw body, with the webhook's secret) and that it
 * is no more than five minutes old. Pass the raw body as received, before any
 * JSON parsing. Returns the event, or throws.
 */
export async function verifyWebhook(args: {
  body: string; headers: Headers | Record<string, string | undefined>; secret: string; now?: number;
}): Promise<WebhookEvent> {
  const header = (name: string) => (args.headers instanceof Headers ? args.headers.get(name) : args.headers[name]) ?? null;
  const ts = header("x-ls-timestamp");
  const sig = header("x-ls-signature");
  if (!ts || !sig) throw new Error("Webhook: missing x-ls-timestamp or x-ls-signature");
  const at = Number(ts);
  if (!Number.isFinite(at) || Math.abs((args.now ?? Date.now()) - at) > MAX_SKEW_MS) throw new Error("Webhook: too old (or the clocks disagree)");
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", enc.encode(args.secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode(`${ts}.${args.body}`)));
  const want = [...mac].map((b) => b.toString(16).padStart(2, "0")).join("");
  let diff = want.length ^ sig.length;
  for (let i = 0; i < want.length; i++) diff |= want.charCodeAt(i) ^ (sig.charCodeAt(i) || 0);
  if (diff !== 0) throw new Error("Webhook: bad signature");
  return JSON.parse(args.body) as WebhookEvent;
}
