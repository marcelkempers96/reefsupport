# LinkedIn auto-poster

## Transitions Lab posting calendar

`.github/workflows/transitions-lab-linkedin.yml` posts the 51-day calendar from the Drive folder "00 POSTING CALENDAR - from Tue 12 Jan 2027" to the Transitions Lab company page, one post at 09:00 Amsterdam time every weekday from Tuesday 12 January 2027.

- `linkedin/transitions-lab/calendar.json`: one entry per day (date, caption text, media file, first comment). Edit the text here to change a post.
- `linkedin/transitions-lab/media/`: the carousel PDFs (posted as document posts) and chart PNGs (image posts), the versions named in the Drive overview v3.
- `linkedin/transitions-lab/captions-raw/` and `plan.json`: the caption docs as copied from Drive, and the day-to-file mapping. `node scripts/linkedin/build-calendar.mjs` rebuilds `calendar.json` from them (this overwrites hand edits in `calendar.json`).
- Where a caption says the link is in the first comment, the post body keeps that sentence and the bot adds the link as the first comment from the page. If the caption gives no URL, the report PDF for that report is used.
- If a run is missed, the next run posts the oldest unposted day, so the order never changes.
- Day 11 has a CHECK BEFORE POSTING note in Drive. The bot stops on that day and the run fails, so GitHub emails you. Check the text, then go to Actions > LinkedIn Transitions Lab calendar > Run workflow with `only` = `day-11`.
- `node scripts/linkedin/calendar.mjs --preview` shows every queued post.
- The calendar is a copy of Drive as of 21 December 2026. Later edits in Drive are not picked up until the copy is refreshed.

## Reef Support content

Posts everything published on reef.support to a LinkedIn company page, one post per run, through LinkedIn's official API. It is free: the LinkedIn API costs nothing and the GitHub Action takes a few seconds per run. It does not use browser automation or scraping, which break LinkedIn's terms and get accounts restricted.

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

## Setup: posting as the company page

The bot only posts as a LinkedIn company page and refuses a personal profile (owner instruction, Dec 2026). Posting as a page needs LinkedIn's **Community Management API**, which is free but reviewed by LinkedIn first (days to a few weeks).

1. At https://www.linkedin.com/developers/apps create an app linked to the company page, and have a page admin verify it (app **Settings** tab, **Verify**). LinkedIn may ask for an app with no other products on it for this API.
2. **Products** tab: request **Community Management API** and fill in the access form. Wait for approval.
3. Token generator (https://www.linkedin.com/developers/tools/oauth/token-generator): pick that app, tick `w_organization_social`, generate while logged in as a page admin, copy the token.
4. GitHub repo > Settings > Secrets and variables > Actions:
   - `LINKEDIN_ACCESS_TOKEN`: the token
   - `LINKEDIN_AUTHOR`: `urn:li:organization:<number>`, where the number is in the page's admin URL (`linkedin.com/company/<number>/admin`)
5. Run the workflow from the Actions tab once to check it.

Until `LINKEDIN_AUTHOR` holds a company page, every run stops with an error and posts nothing.

With a computer you can use `npm run linkedin:auth -- --org` instead of step 3 (needs `http://localhost:8765/callback` as a redirect URL on the app).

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
