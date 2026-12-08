# Handoff: finish deploying Event Quiz (not-kahoot) to Cloudflare

**Repo:** `inbar-collab/not-kahoot` (public; GitHub repo id `1434872258`). **Branch:** `claude/compassionate-ride-i64399`, which is the repo's default branch. Push only there, and don't open a PR unless asked.
**Goal:** the app runs on Cloudflare Workers at **https://event-quiz.shelfit-app.workers.dev**. Retire Vercel once the user confirms Cloudflare works.
**User:** Inbar, who writes in Hebrew and English and likes short updates with screenshots.

## State as of 2026-12-06 (end of the previous session)

### Already done
- **Supabase project `cpeamndnvkiaxopccyto` was paused.** A restore was started with Supabase MCP `restore_project`, and its status was `COMING_UP`.
- **Cloudflare (account `0a3db6591d83376a14777cd3fc9b70ee`, workers.dev subdomain `shelfit-app`):**
  - Worker **`event-quiz`** is created. It currently runs a placeholder that says "Event Quiz is being deployed…".
  - Its workers.dev address is enabled.
  - Plain-text variables already on it: `NEXT_PUBLIC_SUPABASE_URL=https://cpeamndnvkiaxopccyto.supabase.co`, `NEXT_PUBLIC_SUPABASE_ANON_KEY=sb_publishable_oHJg65nYirIrEyB4egDDEA_3VyaNgkH` (a public key), and `APP_BASE_URL=https://event-quiz.shelfit-app.workers.dev`.
- **Repo:**
  - OpenNext adapter set up: `wrangler.jsonc` (Worker `event-quiz`, `keep_vars: true` so the variables and secrets above survive deploys) and `open-next.config.ts`.
  - `npx opennextjs-cloudflare build` succeeds locally. It warns that Node middleware (`src/proxy.ts`) and Cache Components are only partly supported on Cloudflare.
- **Pushed features:** Hanukkah template, question timer and autopilot, the soft "product quiz" phone design, answer modes (who decides the right answer), and random players as answers with a vote chart on crowd reveals.

### Not done yet, in order

1. **Database:**
   - Wait for `get_project` to show `ACTIVE_HEALTHY`.
   - Apply these five migrations (the first four were applied to production on 2026-12-08; check `list_migrations`) with Supabase MCP `apply_migration` (name + file contents), in order:
     1. `supabase/migrations/20261206000000_hanukkah_template.sql`
     2. `supabase/migrations/20261206000100_question_timer.sql`
     3. `supabase/migrations/20261207000000_answer_modes.sql` (answer modes: the star / set in advance / the crowd decides; adds `lock_popular`, updates `start_game` and `birthday_lock`)
     4. `supabase/migrations/20261208000000_player_answers.sql` (random players as answers: `options_source`, `option_player_ids`, `assign_player_options`, updates `start_game`)
     5. `supabase/migrations/20261208100000_speed_points.sql` (speed points; allows up to 3 practice questions)
   - The current code reads the new columns, so games won't load anywhere (Vercel or Cloudflare) until all five are applied.
   - Confirm with `list_migrations`.
2. **Automatic deploys from GitHub (Workers Builds),** through the `cloudflare` MCP server (`mcp__cloudflare__execute`).
   - A GitHub connection for org `inbar-collab` already exists (`provider_account_id` `346214457`, made for the `shelfit` Worker), and its build token can be reused (`build_token_uuid` `20bc7dbf-df8d-49b4-907d-3eec06b108a0`).
   - The previous session was about to run the call below:
   ```js
   async () => {
     const scripts = (await cloudflare.request({ method: "GET", path: `/accounts/${accountId}/workers/scripts` })).result;
     const tag = scripts.find((s) => s.id === "event-quiz").tag;
     const conn = await cloudflare.request({ method: "PUT", path: `/accounts/${accountId}/builds/repos/connections`,
       body: { provider_type: "github", provider_account_id: "346214457", provider_account_name: "inbar-collab", repo_id: "1434872258", repo_name: "not-kahoot" } });
     const trig = await cloudflare.request({ method: "POST", path: `/accounts/${accountId}/builds/triggers`, body: {
       external_script_id: tag, repo_connection_uuid: conn.result.repo_connection_uuid,
       build_token_uuid: "20bc7dbf-df8d-49b4-907d-3eec06b108a0", trigger_name: "Event Quiz (deploy on push)",
       build_command: "npx opennextjs-cloudflare build", deploy_command: "npx opennextjs-cloudflare deploy",
       root_directory: "/", branch_includes: ["claude/compassionate-ride-i64399"], branch_excludes: [],
       path_includes: ["*"], path_excludes: ["docs/*", "*.md"], build_caching_enabled: true } });
     await cloudflare.request({ method: "PATCH", path: `/accounts/${accountId}/builds/triggers/${trig.result.trigger_uuid}/environment_variables`, body: {
       NEXT_PUBLIC_SUPABASE_URL: { is_secret: false, value: "https://cpeamndnvkiaxopccyto.supabase.co" },
       NEXT_PUBLIC_SUPABASE_ANON_KEY: { is_secret: false, value: "sb_publishable_oHJg65nYirIrEyB4egDDEA_3VyaNgkH" },
       APP_BASE_URL: { is_secret: false, value: "https://event-quiz.shelfit-app.workers.dev" } } });
     return trig.result.trigger_uuid;
   }
   ```
   - If the repo connection is refused, the Cloudflare GitHub app may only have access to `shelfit`. Ask the user to add `not-kahoot` to the app: GitHub → Settings → Applications → Cloudflare Workers and Pages → Repository access.
   - Then start a build: `POST /accounts/{id}/builds/triggers/{trigger_uuid}/builds` with `{ "branch": "claude/compassionate-ride-i64399" }`.
   - Follow it with `GET .../builds/builds/{build_uuid}` and `.../logs`. Fix any build failure in the repo and push; each push re-deploys.
3. **Secrets. Only the user can do this.**
   - The previous session could not and should not read them: Vercel stores `GEMINI_API_KEY` as write-only, and a safety check blocked reading the service key.
   - Ask the user to add two **Secrets** in the Cloudflare dashboard: Workers & Pages → `event-quiz` → Settings → Variables and Secrets → Add → type **Secret**.
     - `SUPABASE_SERVICE_ROLE_KEY`: from Supabase → Project Settings → API Keys, the secret key (`sb_secret_…`).
     - `GEMINI_API_KEY`: from Google AI Studio. Only the AI quiz builder needs it.
   - Never ask them to paste secrets into the chat.
4. **Google sign-in. Only the user can do this.** In Supabase → Authentication → URL Configuration, add `https://event-quiz.shelfit-app.workers.dev/**` to Redirect URLs. Change the Site URL when Cloudflare becomes the main address.
5. **Test the live Worker.**
   - The cloud session's network blocks `*.workers.dev` and `*.supabase.co`. Propose adding the exact host `event-quiz.shelfit-app.workers.dev` with `update_environment`, or read Worker logs through the API (observability is on).
   - Check:
     - The landing page loads.
     - `/api/me` responds.
     - Creating a quiz after Google sign-in works.
     - The TV `/screen/CODE`, guest `/join/CODE` and star links work.
     - Photo upload works.
     - The timer and autopilot work.
   - **Risk:** under local `wrangler dev`, every page returned 500 with `Request was cancelled` (an outbound fetch failing). That's probably only the sandbox's network, but if the real Worker shows it too:
     - First suspect: `src/proxy.ts`, which runs as Node middleware and refreshes the Supabase session.
     - Second suspect: `cacheComponents: true` in `next.config.ts`.
6. **Retire Vercel** (project `prj_9sIiKXCALybZPzqQ4LjnN48SuFam`, team `inbar204-3815`, domain `eventquiz-party.vercel.app`) only after the user confirms Cloudflare works: pause it with the Vercel MCP and remove `vercel.json`.

## Notes

- **Cloudflare MCP:** works (`whoami` returned inbar204@gmail.com). It can't create API tokens (OAuth has no scope for that), so deploy through Workers Builds, not wrangler with a token. The user declined giving a token through the credential form.
- **Don't** put model names in commits. End commits with the session's `Co-Authored-By` / `Claude-Session` lines. Don't push family photos. `.env*` stays gitignored.
- **Local dev:**
  - Local Supabase runs in Docker: start containerd and dockerd, then `SUPABASE_INTERNAL_IMAGE_REGISTRY=docker.io npx supabase start`.
  - The container's environment variables point at production, so run with `set -a; . ./.env.local; set +a`.
  - Turbopack in this container sometimes serves stale CSS after editing `globals.css`. Fix: stop `next dev`, `rm -rf .next`, restart.
- **Tests:**
  - `npx vitest run` (30 tests).
  - `node scripts/e2e.mjs` (full game; needs local Supabase and `next dev`).
  - `npx eslint src scripts`, `npx tsc --noEmit`.
- **Next 16 here differs from older versions:** read `node_modules/next/dist/docs/` before changing Next APIs (see `AGENTS.md`).
