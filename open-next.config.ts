// OpenNext adapter config for Cloudflare Workers.
// The app is fully dynamic (live games), so prerendered shells are served
// read-only from the static assets; no R2/KV cache is needed.
import { defineCloudflareConfig } from "@opennextjs/cloudflare";
import staticAssetsIncrementalCache from "@opennextjs/cloudflare/overrides/incremental-cache/static-assets-incremental-cache";

export default defineCloudflareConfig({
  incrementalCache: staticAssetsIncrementalCache,
});
