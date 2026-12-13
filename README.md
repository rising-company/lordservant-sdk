# @lordservant/sdk

A small typed client for the [Lord Servant](https://lordservant.org) API, and a
checker for its webhooks. One file, no dependencies. Runs wherever `fetch` and
Web Crypto do: Node 18+, Deno, Bun, browsers and Workers.

## Install

```sh
npm install github:rising-company/lordservant-sdk
# or a fixed version
npm install github:rising-company/lordservant-sdk#v0.1.2
```

Or copy the single file: `curl -O https://lordservant.org/developers/lordservant-sdk.ts`.

## Use

```ts
import { createClient, verifyWebhook } from "@lordservant/sdk";

// Every organization's API is on its own address: https://<organization>.lordservant.org/api/v1
const ls = createClient({ organization: "yourchurch", key: process.env.LS_KEY });

const { sermons } = await ls.sermons();         // needs a key with read:sermons
const { events } = await ls.public.events();    // public data needs no key

// In a webhook handler, with the raw request body:
const event = await verifyWebhook({ body, headers: request.headers, secret: process.env.LS_WEBHOOK_SECRET });
```

Try it against the demo church with `organization: "demo"`; its public data needs no key.

Errors from the API are thrown as `LordServantError`, with the HTTP `status` and the
`application/problem+json` body.

## Reference

- Developer guide: <https://lordservant.org/developers>
- OpenAPI 3.1 description: `https://<organization>.lordservant.org/api/v1/openapi.json`
- API keys and webhooks: an organization's admins create them in Settings.

## Development

```sh
npm install
npm test        # vitest
npm run compile # dist/: ESM JavaScript and type definitions, committed so installs from GitHub need no build
```

This repository is published from the Lord Servant monorepo; open issues here.

MIT licensed.
