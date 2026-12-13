import { defineConfig } from "cf/config";

// The site is an assets-only Worker: `npm run deploy` builds dist/ with Vite
// and uploads it with `cf deploy dist`. The domains are attached on each deploy.
//
// www.warrick.band is the primary address. Two settings on the warrick.band
// zone, made in Cloudflare rather than here, finish the job: a redirect rule
// sends warrick.band to https://www.warrick.band with a 301 (keeping the path
// and query), and Always Use HTTPS sends http:// to https://.
export default defineConfig({
  worker: {
    name: "warrick-band",
    compatibilityDate: "2026-12-10",
    domains: ["warrick.band", "www.warrick.band"],
  },
});
