// LinkedIn auto-poster for reef.support.
//
// Builds one LinkedIn post per published item (insights, then projects, plus any
// hand-written posts in extra.json), skips what posted.json says is already out,
// checks the text against the accuracy rules in CLAUDE.md, and publishes the next
// item through LinkedIn's official Posts API. One post per run.
//
// Usage:
//   node scripts/linkedin/post.mjs --preview      list every queued post, publish nothing
//   node scripts/linkedin/post.mjs                publish the next queued post
//   node scripts/linkedin/post.mjs --only <key>   publish one given item (e.g. project:coral-ai)
//
// Environment (see scripts/linkedin/README.md):
//   LINKEDIN_ACCESS_TOKEN  OAuth token with w_member_social or w_organization_social
//   LINKEDIN_AUTHOR        urn:li:person:<id> or urn:li:organization:<id>
//   LINKEDIN_VERSION       optional API version YYYYMM (default: two months ago)
//   LINKEDIN_SKIP_LIVE_CHECK=1  post even if the page is not live on reef.support yet
import { readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs';

const root = new URL('../../', import.meta.url);
const here = new URL('./', import.meta.url);
const read = (u) => readFileSync(u, 'utf8');
const json = (u) => JSON.parse(read(u));

const SITE = 'https://reef.support';
const args = process.argv.slice(2);
const PREVIEW = args.includes('--preview');
const ONLY = args.includes('--only') ? args[args.indexOf('--only') + 1] : null;

// Projects with these statuses are history, not news: never queued.
const SKIP_STATUS = /^(closed|superseded)$/i;

const HASHTAGS = {
  'coral-reefs': ['CoralReefs', 'MarineConservation', 'AI'],
  'mangroves-blue-carbon': ['Mangroves', 'BlueCarbon', 'NatureBasedSolutions'],
  'coastal-water': ['WaterQuality', 'EarthObservation', 'Copernicus'],
  'field-programmes': ['CoralRestoration', 'Indonesia', 'OceanScience'],
};

// ---------- accuracy guard (CLAUDE.md sections 1 and 5) ----------
const BLOCK = [
  [/marimap|marisight|marispot|marifield|reef ranger|travel\.reef|carmabi|stinapa|stenapa|belize|seven countries/i, 'removed name or claim'],
  [/30\+ organi[sz]ations|75% of the world|\b\d+x faster|13-class|early warning|forecast|predictive alert/i, 'claim that must never appear'],
  [/1\.2 million/i, 'funding total is hidden until a breakdown exists'],
  [/cutting-edge|revolutionary|world-class|leverage|unlock|game-changer|value proposition|storytelling|elevator pitch/i, 'hype or jargon word'],
  [/\u2014/, 'em dash'],
  [/\[TO CONFIRM/i, 'unconfirmed fact'],
  [/adopt-a-coral|voucher/i, 'removed offer'],
];
export function check(text) {
  return BLOCK.filter(([re]) => re.test(text)).map(([, why]) => why);
}

// ---------- sources ----------
const clean = (s = '') => s.replace(/\[TO CONFIRM[^\]]*\]/gi, '').replace(/\s{2,}/g, ' ').replace(/\s+([.,;:)])/g, '$1').trim();

function frontmatter(src) {
  const m = src.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  const data = {};
  if (!m) return data;
  for (const line of m[1].split(/\r?\n/)) {
    const kv = line.match(/^([A-Za-z_][\w-]*):\s*(.*)$/);
    if (kv) data[kv[1]] = kv[2].replace(/^(['"])(.*)\1$/, '$2').trim();
  }
  return data;
}

function insights() {
  const dir = new URL('src/content/insights/', root);
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { recursive: true })
    .filter((f) => String(f).endsWith('.md'))
    .map((f) => {
      const slug = String(f).replace(/\.md$/, '');
      const d = frontmatter(read(new URL(f, dir)));
      const kicker = d.type === 'Event' ? 'Event' : d.type === 'News' ? 'News' : 'From the field';
      return {
        key: `insight:${slug}`,
        date: d.date ? new Date(d.date) : new Date(0),
        url: `${SITE}/insights/${slug}`,
        title: d.title,
        description: d.summary,
        og: null,
        text: [`${kicker}: ${d.title}`, d.summary, `Read it on our site:`],
        tags: HASHTAGS[d.area] || ['OceanScience', 'CoralReefs'],
      };
    })
    .sort((a, b) => b.date - a.date);
}

function projects() {
  return json(new URL('src/data/projects.json', root))
    .filter((p) => p.publish && !SKIP_STATUS.test(p.status))
    .map((p) => {
      const years = /TO CONFIRM/i.test(p.years) ? '' : p.years;
      const where = [p.country, years].filter(Boolean).join(', ');
      const partners = clean(p.partners || '');
      const lines = [
        `Project: ${p.title}${where ? ` (${where})` : ''}`,
        clean(p.summary),
        clean(p.problem),
        [`Status: ${p.status}.`, partners && partners !== 'None' ? `Partners: ${partners}.` : ''].filter(Boolean).join(' '),
        'More on the project page:',
      ];
      return {
        key: `project:${p.id}`,
        url: `${SITE}/projects/${p.id}`,
        title: p.title,
        description: clean(p.summary),
        og: new URL(`public/og/projects/${p.id}.png`, root),
        text: lines,
        tags: [...new Set([...(HASHTAGS[p.area] || []), ...(HASHTAGS[p.secondaryArea] || [])])].slice(0, 4),
      };
    });
}

// extra.json: [{ "key": "news-2027-01", "text": "Post body", "url": "https://reef.support/...", "title": "...", "notBefore": "2027-01-15", "tags": ["CoralReefs"] }]
function extras() {
  const today = new Date();
  return json(new URL('extra.json', here))
    .filter((e) => !e.notBefore || new Date(e.notBefore) <= today)
    .map((e) => ({
      key: `extra:${e.key}`,
      url: e.url || null,
      title: e.title || 'Reef Support',
      description: e.description || '',
      og: null,
      text: [e.text, e.url ? 'Read more:' : ''].filter(Boolean),
      tags: e.tags || [],
    }));
}

// ---------- post text ----------
function plain(item) {
  const body = item.text.filter(Boolean).join('\n\n');
  const url = item.url ? `\n${item.url}` : '';
  const tags = item.tags.length ? `\n\n${item.tags.map((t) => `#${t}`).join(' ')}` : '';
  return body + url + tags;
}

// LinkedIn "little text" format: reserved characters must be escaped or the post is cut off.
const esc = (s) => s.replace(/[\\|{}@\[\]()<>#*_~]/g, (c) => `\\${c}`);
function commentary(item) {
  const body = esc(item.text.filter(Boolean).join('\n\n'));
  const url = item.url ? `\n${item.url}` : '';
  const tags = item.tags.length ? `\n\n${item.tags.map((t) => `{hashtag|\\#|${t}}`).join(' ')}` : '';
  return body + url + tags;
}

// ---------- LinkedIn API ----------
function apiVersion() {
  if (process.env.LINKEDIN_VERSION) return process.env.LINKEDIN_VERSION;
  const d = new Date();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() - 2);
  return `${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}
function headers(extra = {}) {
  return {
    Authorization: `Bearer ${process.env.LINKEDIN_ACCESS_TOKEN}`,
    'LinkedIn-Version': apiVersion(),
    'X-Restli-Protocol-Version': '2.0.0',
    ...extra,
  };
}
async function fail(res, what) {
  const body = await res.text();
  const hint = res.status === 401 ? ' The access token is missing or expired (they last 60 days): generate a new one (Token generator in the LinkedIn developer portal, or `npm run linkedin:auth`) and update the LINKEDIN_ACCESS_TOKEN secret.' : '';
  throw new Error(`${what} failed: HTTP ${res.status} ${body}${hint}`);
}

async function uploadImage(file, author) {
  const init = await fetch('https://api.linkedin.com/rest/images?action=initializeUpload', {
    method: 'POST',
    headers: headers({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ initializeUploadRequest: { owner: author } }),
  });
  if (!init.ok) await fail(init, 'Image upload init');
  const { value } = await init.json();
  const put = await fetch(value.uploadUrl, { method: 'PUT', headers: headers({ 'Content-Type': 'image/png' }), body: readFileSync(file) });
  if (!put.ok) await fail(put, 'Image upload');
  return value.image;
}

// Without LINKEDIN_AUTHOR, post as the person the token belongs to (needs the openid and profile scopes).
async function resolveAuthor() {
  if (process.env.LINKEDIN_AUTHOR) return process.env.LINKEDIN_AUTHOR;
  const res = await fetch('https://api.linkedin.com/v2/userinfo', { headers: { Authorization: `Bearer ${process.env.LINKEDIN_ACCESS_TOKEN}` } });
  if (!res.ok) await fail(res, 'Looking up the token owner (tick openid and profile when generating the token, or set LINKEDIN_AUTHOR)');
  return `urn:li:person:${(await res.json()).sub}`;
}

async function publish(item) {
  if (!process.env.LINKEDIN_ACCESS_TOKEN) throw new Error('Set the LINKEDIN_ACCESS_TOKEN secret (see scripts/linkedin/README.md).');
  const author = await resolveAuthor();
  const post = {
    author,
    commentary: commentary(item),
    visibility: 'PUBLIC',
    distribution: { feedDistribution: 'MAIN_FEED', targetEntities: [], thirdPartyDistributionChannels: [] },
    lifecycleState: 'PUBLISHED',
    isReshareDisabledByAuthor: false,
  };
  if (item.url) {
    const article = { source: item.url, title: item.title, description: item.description };
    const img = item.og && existsSync(item.og) ? item.og : new URL('public/og/default.png', root);
    try {
      article.thumbnail = await uploadImage(img, author);
    } catch (e) {
      console.warn(`Posting without a thumbnail: ${e.message}`);
    }
    post.content = { article };
  }
  const res = await fetch('https://api.linkedin.com/rest/posts', {
    method: 'POST',
    headers: headers({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(post),
  });
  if (!res.ok) await fail(res, 'Post');
  return res.headers.get('x-restli-id') || 'unknown';
}

async function isLive(url) {
  if (!url || process.env.LINKEDIN_SKIP_LIVE_CHECK === '1') return true;
  try {
    const res = await fetch(url, { method: 'HEAD', redirect: 'follow' });
    return res.ok;
  } catch {
    return false;
  }
}

// ---------- main ----------
const postedFile = new URL('posted.json', here);
const posted = json(postedFile);
const queue = [...extras(), ...insights(), ...projects()].filter((i) => !posted[i.key]);

if (PREVIEW) {
  console.log(`${queue.length} item(s) queued, in posting order:\n`);
  for (const item of queue) {
    const problems = check(plain(item));
    console.log(`=== ${item.key}${problems.length ? `  BLOCKED: ${problems.join(', ')}` : ''}\n${plain(item)}\n`);
  }
  process.exit(0);
}

const candidates = ONLY ? queue.filter((i) => i.key === ONLY) : queue;
if (ONLY && !candidates.length) throw new Error(`${ONLY} is not in the queue (unknown key, or already posted).`);

let blocked = 0;
for (const item of candidates) {
  const problems = check(plain(item));
  if (problems.length) {
    console.error(`Skipping ${item.key}: ${problems.join(', ')}. Fix the source text first.`);
    blocked++;
    continue;
  }
  if (!(await isLive(item.url))) {
    console.log(`Skipping ${item.key} for now: ${item.url} is not live yet.`);
    continue;
  }
  const urn = await publish(item);
  posted[item.key] = { urn, date: new Date().toISOString().slice(0, 10) };
  writeFileSync(postedFile, JSON.stringify(posted, null, 2) + '\n');
  console.log(`Posted ${item.key} as ${urn}`);
  process.exit(0);
}
console.log('Nothing to post.');
if (blocked) process.exit(1);
