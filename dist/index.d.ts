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
    id: string;
    title: string;
    summary: string;
    place: string;
    visibility: Visibility;
    startsAt: string;
    endsAt: string;
    closesAt: string | null;
    registration: "not_yet" | "open" | "closed" | "over";
    feeCents: number;
    kind: "simple" | "conference";
};
export type Events = {
    timezone: string;
    events: Event[];
    url?: string;
};
export type IssueSummary = {
    date: string;
    title: string;
    url: string;
};
export type Issue = {
    date: string;
    title: string;
    url: string;
    blocks: {
        type: string;
        visibility: string;
        data: Record<string, unknown>;
    }[];
    announcements?: Record<string, unknown>[];
    events?: Record<string, unknown>[];
};
export type Sermon = {
    id: string;
    date: string;
    title: string;
    speakerName: string;
    interpreterName: string;
    congregationName: string;
    scripture: {
        book: string;
        range: string;
    }[];
    seriesTitle: string | null;
    summary: string;
    video: {
        provider: string;
        id: string;
    } | null;
};
export type Lesson = {
    date: string;
    title: string;
    teachers: string;
    room: string;
    slidesUrl: string;
};
export type School = {
    term: {
        year: number;
        season: string;
        startsOn: string;
        endsOn: string;
    } | null;
    courses: {
        id: string;
        title: string;
        level: string;
        description: string;
        congregation: string;
        lessons: Lesson[];
    }[];
};
export type Song = {
    id: string;
    titleZh: string;
    titleEn: string;
    authors: string;
    key: string;
    themes: string[];
    rights: "public_domain" | "ccli" | "ours";
    ccliNumber: string;
};
export type Book = {
    id: string;
    title: string;
    authors: string;
    callNumber: string;
    isbn: string;
    language: string;
    publisher: string;
    year: number | null;
    type: string;
    typeZh: string;
    status: "on_shelf" | "out" | "overdue" | "held";
    dueOn: string | null;
};
export type Field = {
    id: string;
    name: string;
    region: string;
    sensitivity: "open" | "sensitive" | "closed";
    focus: string;
    howToPray: string;
    workers: number;
};
export type Team = {
    id: string;
    title: string;
    purpose: string;
    departs: string;
    returns: string;
    capacity: number;
    costCents: number;
    status: string;
    accepted: number;
    leaders: string[];
    field: Field;
};
export type Person = {
    id: string;
    name: string;
    groups: string[];
    household: {
        name: string;
        members: string[];
    } | null;
    contact: Partial<Record<"phone" | "email" | "address" | "birthday", string>>;
};
export type Organization = {
    slug: string;
    name: string;
    chineseName?: string;
    modules: string[];
    logoUrl?: string;
    brandHue?: number;
    url: string;
};
export type PublicMissions = {
    regions: {
        region: string;
        focus: string[];
        fields: number;
        workers: number;
    }[];
    teams: {
        region: string;
        month: string;
        status: string;
        members: number;
    }[];
};
export type KeyInfo = {
    name: string;
    organization: string;
    scopes: string[];
    expiresAt: string;
};
/** A problem the API answered (application/problem+json): its HTTP status and title. */
export declare class LordServantError extends Error {
    readonly status: number;
    readonly title: string;
    constructor(status: number, title: string);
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
export declare function createClient(opts: ClientOptions): {
    /** What this key may do. */
    key: () => Promise<KeyInfo>;
    events: () => Promise<Events>;
    /** Published bulletins, or one (every block) with a date. */
    bulletin: {
        (): Promise<{
            issues: IssueSummary[];
        }>;
        (date: string): Promise<Issue>;
    };
    sermons: () => Promise<{
        sermons: Sermon[];
    }>;
    school: () => Promise<School>;
    /** Approved songs. Never lyrics. */
    worship: () => Promise<{
        songs: Song[];
    }>;
    /** The catalogue. Never who has a book. */
    library: () => Promise<{
        books: Book[];
    }>;
    missions: () => Promise<{
        fields: Field[];
        teams: Team[];
    }>;
    /** Listed adults, with only what each shares with everyone. */
    directory: () => Promise<{
        people: Person[];
    }>;
    /** No key needed. */
    public: {
        organization: () => Promise<Organization>;
        bulletin: {
            (): Promise<{
                issues: IssueSummary[];
            }>;
            (date: string): Promise<Issue>;
        };
        events: () => Promise<Events>;
        missions: () => Promise<PublicMissions>;
    };
};
/** A webhook delivery's body. `id` is stable: ignore one you have already handled. */
export type WebhookEvent = {
    id: string;
    type: string;
    organization: string;
    createdAt: string;
    data: Record<string, unknown>;
};
/**
 * Check a webhook delivery: its signature (HMAC-SHA256 of
 * x-ls-timestamp + "." + the raw body, with the webhook's secret) and that it
 * is no more than five minutes old. Pass the raw body as received, before any
 * JSON parsing. Returns the event, or throws.
 */
export declare function verifyWebhook(args: {
    body: string;
    headers: Headers | Record<string, string | undefined>;
    secret: string;
    now?: number;
}): Promise<WebhookEvent>;
