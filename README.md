# Sebahadin Denur’s portfolio

GitHub Pages serves the files built from `site/`. The only database operation is a contact form submission. A Cloudflare Worker validates it and writes the message to MongoDB Atlas. The résumé, project details and work history stay available if the database is offline.

## Local setup

Use Node 24.3 or newer and run `npm ci` in the repository root. Add **one secret** to the existing root `.env` file, using [.env.example](.env.example) as a template.

```dotenv
MONGODB_URI="mongodb+srv://portfolio_writer:PASSWORD@CLUSTER.mongodb.net/?retryWrites=true&w=majority"
```

1. In Atlas, create database `portfolio` and collection `messages`. Give a dedicated database user permission to insert into that collection. Use a strong, unique password. Keep management and read access separate.
2. Copy the Drivers connection string from Atlas, replacing the username, password and cluster host. Percent-encode special characters in the password. Use a database user, separate from your Atlas account login.
3. Add your local public IP to the [Atlas project IP access list](https://www.mongodb.com/docs/atlas/security/ip-access-list/). For production, allow the Worker's outbound connections too. [Cloudflare's TCP documentation](https://developers.cloudflare.com/workers/runtime-apis/tcp-sockets/) explains why its published proxy IP ranges won't work here. If you need a fixed allowlist, use a controlled egress address. Opening access to all IPs exposes the database login to the internet.
4. Run `npm run dev` and open http://127.0.0.1:4173. Wrangler loads the local secret for the API on port 8787. Restart the command after changing static assets. Use a test database for development since successful submissions create real records.
5. Run `npm test` for the offline API tests. Use `npm run build` to generate the static site in `dist/`. Without a public Worker URL, the production build shows direct email contact and hides the form.

## Publish

1. Run `npx wrangler login` and then `npm run deploy:api`. This sends only `MONGODB_URI` from the local file as a [Worker secret](https://developers.cloudflare.com/workers/configuration/secrets/). Repeat after changing the Worker or rotating the password. No Cloudflare token is needed in the repository.
2. In GitHub, go to **Settings → Secrets and variables → Actions → Variables**. Create a repository variable named `WORKER_URL` with the HTTPS origin Wrangler printed, for example `https://sebahadin-contact.your-subdomain.workers.dev`. Omit the path. This URL is public. Keep database credentials out of GitHub Pages.
3. Choose **Settings → Pages → Source → GitHub Actions** before pushing the rebuild to `main`. The [Pages workflow](.github/workflows/pages.yml) runs tests, builds the site and publishes only `dist/`. To apply a changed URL without a new push, manually run **Publish portfolio** under Actions.
4. The expected site address is `https://sebahadin.github.io/Sebahadin_Portfolio/`. If the domain changes, update `SITE_ORIGIN` in `wrangler.jsonc` to the new origin without the repository path, and redeploy the Worker.
5. Send a test through the published form and check **Atlas → Data Explorer → portfolio → messages**. Each successful submission stores name, email, message, a server timestamp and MongoDB's generated ID. There are no email notifications. The endpoint does not serve stored messages.

## Operation

- The Worker accepts JSON at `POST /api/contact`. Inputs have size limits, a hidden spam field and a per-IP rate limit of five submissions per minute per Cloudflare location. Browser origin checks are not authentication.
- The browser shows the thank-you page only after an acknowledged insert. A failure leaves the draft in the form and provides a direct email address.
- [Free Atlas clusters can pause after 30 days of inactivity](https://www.mongodb.com/docs/atlas/pause-terminate-cluster/). Static page views do not access Atlas. Resume a paused cluster from the Atlas console.
- The existing Chatbase assistant loads on request. Its training content is managed separately in Chatbase.
- Update the public profile and project details in `site/index.html`. The public résumé is a standalone PDF in `site/assets/`.
