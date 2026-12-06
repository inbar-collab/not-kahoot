# Handoff: deploy Event Quiz (not-kahoot) to Cloudflare

**Repo:** `inbar-collab/not-kahoot` · **Branch:** `claude/compassionate-ride-i64399` (push only here, no PR unless asked)
**Goal:** run the app on Cloudflare Workers instead of Vercel, then retire Vercel.
**Owner:** Inbar (Hebrew + English speaker; prefers short updates and screenshots).

## Step 0: wake the database

On 2026-12-06 the Supabase project `cpeamndnvkiaxopccyto` was **paused** (status `INACTIVE`, the free-tier pause after inactivity). Every database call timed out, so the live site couldn't run games.

1. Restore it: Supabase MCP `restore_project`, or the user clicks "Restore" in the Supabase dashboard.
2. Wait until `get_project` shows `ACTIVE_HEALTHY`.
3. Apply the two pending migrations, in this order:
   - `supabase/migrations/20261206000000_hanukkah_template.sql`
   - `supabase/migrations/20261206000100_question_timer.sql`, which adds the question timer and autopilot columns and updates `start_game`.

   Use Supabase MCP `apply_migration`, with the file contents. **The deployed code (Vercel or Cloudflare) reads the new columns, so games won't load until the timer migration is applied.**

Tell the user that free projects pause again after about 7 days without traffic. A paid plan, or a small scheduled ping, avoids that.

## What the app is

A Kahoot-style party quiz built on Next.js 16.4.6 (App Router, `cacheComponents`, `src/proxy.ts`), React 19, Tailwind v4.

- **Supabase:** auth with Google login, Postgres, Realtime and Storage. The Supabase project ref is `cpeamndnvkiaxopccyto`.
- **AI:** Gemini REST API for the quiz builder.
- **Live today:** https://eventquiz-party.vercel.app, Vercel project `prj_9sIiKXCALybZPzqQ4LjnN48SuFam`, team `inbar204-3815`.

## Already done (committed on the branch)

1. **Hanukkah template**, the 9th theme:
   - Template data, questions and strings: `src/lib/templates.ts`, `src/lib/types.ts`, `src/lib/strings.ts`, `src/server/ai.ts`.
   - Look and animations: CSS theme `[data-theme="hanukkah"]` in `src/app/globals.css`, falling-gelt and dreidel backdrop in `src/components/theme/Ambient.tsx`, celebration in `src/lib/confetti.ts`.
   - Score show: the sufganiyah tower under a menorah, in `src/components/shows/ThemeShow.tsx`.
   - **DB migration not yet applied to production:** `supabase/migrations/20261206000000_hanukkah_template.sql`. It widens the `games_template_check` constraint. Until it's applied, creating a Hanukkah quiz fails in production. Apply it with the Supabase MCP (`apply_migration`), then confirm with `list_migrations`.
   - Not yet screenshot-checked in the browser. Typecheck, lint and the 20 unit tests pass.
2. **Cloudflare adapter set up (OpenNext):**
   - `@opennextjs/cloudflare` 1.20 and `wrangler` 4.171 are installed, and Next was bumped to 16.4.6 (OpenNext needs at least 16.4.5).
   - Config files: `wrangler.jsonc` (Worker name `event-quiz`, `nodejs_compat`, assets in `.open-next/assets`, self-reference service binding) and `open-next.config.ts` (static-assets incremental cache, so no R2 or KV is needed).
   - Scripts: `npm run cf:build`, `npm run cf:preview`, `npm run cf:deploy`.
   - `npx opennextjs-cloudflare build` **succeeds**, with two warnings:
     - "Node.js middleware support is experimental", because of `src/proxy.ts`.
     - "Cache Components are not fully supported on Cloudflare yet". See https://github.com/opennextjs/opennextjs-cloudflare/pull/1318.
   - OpenNext was chosen over vinext so the real Next build stays unchanged. Cloudflare's own guidance prefers vinext for new projects; reconsider vinext only if OpenNext can't be made to work.

## Open problem to check first

Under local `wrangler dev` (port 8787), every page returned **500** and `/api/me` returned 200. The log shows `Error: Request was cancelled` from miniflare's undici fetch, meaning an outbound fetch failed. It's most likely a sandbox artifact: miniflare doesn't use the container's `HTTPS_PROXY`, so the Worker can't reach Supabase or anything else from the cloud container. It may not be a real bug.

How to check:

- **Option A:** deploy and test on the real `*.workers.dev` URL. That URL has to be reachable from the session. Ask to allow that exact host, or check through the Cloudflare MCP.
- **Option B:** run a local Supabase (`npx supabase start`, which needs Docker), build with local `NEXT_PUBLIC_*` values, and test against `127.0.0.1`.

If pages still fail after that:

- **First suspect: `src/proxy.ts`** (Node middleware on Cloudflare). It refreshes the Supabase session. Try making it edge-compatible, or narrowing its `matcher`.
- **Second suspect: `cacheComponents: true`** in `next.config.ts`. Removing it may need small page changes around `Suspense` and `connection()`.
- Run `npm run test:e2e` against the Worker as the final check: `BASE=http://127.0.0.1:8787 node scripts/e2e.mjs`, with a local Supabase.

## Deploying

The Cloudflare MCP plugin (`https://mcp.cloudflare.com/mcp`) **failed to connect in the previous session**, because the session's network blocked `mcp.cloudflare.com`. If it fails again, ask the user to allow `mcp.cloudflare.com` in the environment's network settings, or propose that with `update_environment`. The user **declined** pasting an API token through the credential form, so use the MCP or the dashboard, not a token in the container.

Recommended path is **Workers Builds** (Git integration, like Vercel):

1. In the Cloudflare dashboard: **Workers & Pages → Create → Import a repository**, then pick `inbar-collab/not-kahoot` and the branch above. This is a one-time GitHub connection the user does themselves.
2. Settings:
   - Build command: `npx opennextjs-cloudflare build`
   - Deploy command: `npx opennextjs-cloudflare deploy`
   - Root: `/`
3. **Build variables.** These are needed at build time because `NEXT_PUBLIC_*` values are inlined into the client bundle:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`

   Both are public values. The container has them as environment variables.
4. **Runtime secrets and vars on the Worker** (dashboard, or through the MCP: `PUT /accounts/{account_id}/workers/scripts/event-quiz/secrets`):
   - Secrets: `SUPABASE_SERVICE_ROLE_KEY` (in the container env) and `GEMINI_API_KEY` (stored on Vercel; ask the user before copying it).
   - Vars: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, and `APP_BASE_URL` set to the final Cloudflare URL.
   - Optional: `GEMINI_MODEL`.
   - Never set `AI_MOCK` or the test-mode variables in production.
5. **Supabase Auth, done by the user in the Supabase dashboard:** Authentication → URL Configuration. Add the new Cloudflare URL (`https://<worker>.<subdomain>.workers.dev/**`, plus any custom domain) to the Redirect URLs, and update the Site URL once Cloudflare is the main site. Google sign-in fails until this is done.
6. Verify on the live Worker:
   - The landing page loads.
   - Google sign-in works, and the dashboard and creating a quiz work, including a Hanukkah one.
   - The TV `/screen/CODE`, guest `/join/CODE` and star links work.
   - Photo upload works.
   - The AI builder replies.
   - Check Worker logs for errors (observability is on).
7. **Retire Vercel** only after the user confirms Cloudflare works: pause the Vercel project (Vercel MCP) or disconnect its Git integration, and remove `vercel.json`.

## Rules carried over from the user

- Don't push family photos to the public repo. Don't paste secrets into chat or code. `.env*` files stay gitignored.
- Don't put model names in commits or PRs. End commits with the session's `Co-Authored-By` and `Claude-Session` lines.
- Show the user screenshots of results. Before pushing, run `npm run typecheck`, `npx eslint src`, `npx vitest run` and `npx next build` (or `npm run cf:build`).
- Next 16 here differs from older versions: read `node_modules/next/dist/docs/` before changing Next APIs (see `AGENTS.md`).

## Useful local setup (fresh container)

```sh
npm ci
# local Supabase (Docker): start containerd + dockerd if needed, then
SUPABASE_INTERNAL_IMAGE_REGISTRY=docker.io npx supabase start
# put the local keys in .env.local, then:
set -a; . ./.env.local; set +a; npx next dev
node scripts/e2e.mjs   # full game test (BASE defaults to http://localhost:3000)
```
