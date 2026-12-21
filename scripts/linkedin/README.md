# LinkedIn auto-poster

Posts everything published on reef.support to LinkedIn, one post per run, through LinkedIn's official API. It is free: the LinkedIn API costs nothing and the GitHub Action takes a few seconds per run. It does not use browser automation or scraping, which break LinkedIn's terms and get accounts restricted.

## What it posts, in this order

1. Hand-written posts in `extra.json` whose `notBefore` date has passed
2. Insights in `src/content/insights/`, newest first
3. Projects in `src/data/projects.json` with `publish: true`, except those marked Closed or Superseded

Each post has the text, the page link with its Open Graph image as preview, and hashtags for the practice area. `posted.json` records what is already out, so nothing is posted twice. A page is only posted once it answers on reef.support.

Before posting, the text is checked against the accuracy rules in `CLAUDE.md` (removed names, banned claims, the hidden funding total, hype words, em dashes, `[TO CONFIRM]` markers). A post that fails is skipped and the run fails, so GitHub emails you.

## When it posts

- Tuesday and Thursday at 08:37 UTC (`.github/workflows/linkedin.yml`)
- Right after a new insight or `extra.json` change lands on the default branch
- Whenever you press "Run workflow" on the Actions tab (optionally with one key such as `project:coral-ai`)

See the queue without posting anything: `npm run linkedin:preview`

## Quick setup from a phone (no computer needed)

1. https://www.linkedin.com/developers/apps > Create app, linked to the Reef Support page.
2. Products tab: request **Share on LinkedIn** and **Sign In with LinkedIn using OpenID Connect**.
3. Open https://www.linkedin.com/developers/tools/oauth/token-generator, pick the app, tick `openid`, `profile` and `w_member_social`, generate, and copy the token.
4. GitHub repo > Settings > Secrets and variables > Actions > New repository secret: name `LINKEDIN_ACCESS_TOKEN`, value the token. `LINKEDIN_AUTHOR` is optional: without it the bot posts as the person who owns the token.
5. Merge into the default branch (currently `claude/gallant-archimedes-2ikih8`).

## One-time setup with a computer (about 15 minutes)

1. Create an app at https://www.linkedin.com/developers/apps. LinkedIn asks for a company page to link it to: pick the Reef Support page.
2. On the app's **Products** tab add **Share on LinkedIn** and **Sign In with LinkedIn using OpenID Connect**. Both are self-serve and approved at once.
3. On the **Auth** tab add `http://localhost:8765/callback` as an authorised redirect URL, and copy the client ID and secret.
4. On your own computer, in this repo:
   ```bash
   LINKEDIN_CLIENT_ID=xxx LINKEDIN_CLIENT_SECRET=yyy npm run linkedin:auth
   ```
   Open the link it prints, allow access, and it prints `LINKEDIN_ACCESS_TOKEN` and `LINKEDIN_AUTHOR`.
5. In GitHub: Settings > Secrets and variables > Actions > New repository secret. Add both values.
6. Merge this into the default branch (currently `claude/gallant-archimedes-2ikih8`). Scheduled runs only happen there; if the default branch is renamed, update `branches:` in the workflow too.

## Posting as the company page instead of your profile

The steps above post from your personal profile. Posting as the Reef Support page needs the **Community Management API** product, which LinkedIn grants after a short review of the company (free, usually days to a few weeks). Once approved, run `npm run linkedin:auth -- --org` and set `LINKEDIN_AUTHOR` to `urn:li:organization:<id>`, where the id is the number in the page's admin URL. Nothing else changes.

## Renewing the token

LinkedIn tokens last 60 days and self-serve apps get no refresh token. The auth step prints the expiry date: put a reminder in your calendar a few days before and repeat step 4 and 5. If it lapses, the run fails with a message saying so, and GitHub emails you.

## Hand-written posts

Add to `extra.json`:

```json
[
  {
    "key": "falling-walls-2027",
    "text": "Post text, following the copy rules in CLAUDE.md.",
    "url": "https://reef.support/about/media",
    "title": "Link preview title",
    "notBefore": "2027-01-15",
    "tags": ["CoralReefs"]
  }
]
```
