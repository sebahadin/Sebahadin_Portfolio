# Sebahadin Denur’s portfolio

GitHub Pages serves the files built from `site/`. A Cloudflare Worker validates contact submissions, saves them to MongoDB Atlas, then emails a copy to `sad9798@nyu.edu` through Resend. Clicking Reply addresses the visitor. The résumé, project details and work history stay available if the database is offline.

## Local setup

Use Node 24.3 or newer and run `npm ci` in the repository root. Add the following secrets to the existing root `.env` file, using [.env.example](.env.example) as a template.

```dotenv
MONGODB_URI="mongodb+srv://portfolio_writer:PASSWORD@CLUSTER.mongodb.net/?retryWrites=true&w=majority"
RESEND_API_KEY="re_REPLACE_ME"
```

1. In Atlas, create database `portfolio` and collection `messages`. Give a dedicated database user permission to insert into that collection. Use a strong, unique password. Keep management and read access separate.
2. Copy the Drivers connection string from Atlas, replacing the username, password and cluster host. Percent-encode special characters in the password. Use a database user, separate from your Atlas account login.
3. Add your local public IP to the [Atlas project IP access list](https://www.mongodb.com/docs/atlas/security/ip-access-list/). For production, allow the Worker's outbound connections too. [Cloudflare's TCP documentation](https://developers.cloudflare.com/workers/runtime-apis/tcp-sockets/) explains why its published proxy IP ranges won't work here. If you need a fixed allowlist, use a controlled egress address. Opening access to all IPs exposes the database login to the internet.
4. Create a [Resend API key](https://resend.com/api-keys) with sending access. For a production sender, [verify a domain you control](https://resend.com/domains) and set `RESEND_FROM_EMAIL` in [wrangler.jsonc](wrangler.jsonc) to an address on that domain. The default `onboarding@resend.dev` is a [test sender](https://resend.com/docs/knowledge-base/403-error-resend-dev-domain) and only works here if your Resend account email is `sad9798@nyu.edu`.
5. Run `npm run dev` and open http://127.0.0.1:4173. Wrangler loads local secrets for the API on port 8787. Restart after changing static assets. Successful submissions create real records and, with a configured key, send real email. Without the key, local submissions still save and log a notification warning.
6. Run `npm test` for the offline API tests. Use `npm run build` to generate the static site in `dist/`. Without a public Worker URL, the production build shows direct email contact and hides the form.

## Publish

1. Run `npx wrangler login` and then `npm run deploy:api`. The script uploads only `MONGODB_URI` and `RESEND_API_KEY` from the local file as [Worker secrets](https://developers.cloudflare.com/workers/configuration/secrets/). Repeat after changing the Worker, sender address or credentials. No Cloudflare token is needed in the repository.
2. In GitHub, go to **Settings → Secrets and variables → Actions → Variables**. Create a repository variable named `WORKER_URL` with the HTTPS origin Wrangler printed, for example `https://sebahadin-contact.your-subdomain.workers.dev`. Omit the path. This URL is public. Keep database credentials out of GitHub Pages.
3. Choose **Settings → Pages → Source → GitHub Actions** before pushing the rebuild to `main`. The [Pages workflow](.github/workflows/pages.yml) runs tests, builds the site and publishes only `dist/`. To apply a changed URL without a new push, manually run **Publish portfolio** under Actions.
4. The expected site address is `https://sebahadin.github.io/Sebahadin_Portfolio/`. If the domain changes, update `SITE_ORIGIN` in `wrangler.jsonc` to the new origin without the repository path, and redeploy the Worker.
5. Submit a test using an address you control. Check **Atlas → Data Explorer → portfolio → messages** and the NYU inbox. Open the notification and click Reply to check the recipient. The endpoint does not serve stored messages.

## Operation

- The Worker accepts JSON at `POST /api/contact`. Inputs have size limits, a hidden spam field and a per-IP rate limit of five submissions per minute per Cloudflare location. Browser origin checks are not authentication.
- The browser shows the thank-you page after Atlas acknowledges the insert. A database failure leaves the draft in the form. The Worker then handles email in the background for saved messages only. It sends the visitor's name, email and message as plain text to the fixed NYU inbox. The reply address is supplied by the visitor and is unverified.
- For network errors, rate limits and server errors, the Worker retries once using the same [Resend idempotency key](https://resend.com/docs/dashboard/emails/idempotency-keys). If the notification fails, the saved message remains in Atlas. Check `npx wrangler tail` for the message ID and error status during a test. Check [Resend Emails](https://resend.com/emails) for delivery and bounces.
- [Free Atlas clusters can pause after 30 days of inactivity](https://www.mongodb.com/docs/atlas/pause-terminate-cluster/). Static page views do not access Atlas. Resume a paused cluster from the Atlas console.
- The existing Chatbase assistant loads on request. Its training content is managed separately in Chatbase.
- Update the public profile and project details in `site/index.html`. The public résumé is a standalone PDF in `site/assets/`.
