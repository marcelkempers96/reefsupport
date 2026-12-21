// Small LinkedIn API client shared by the calendar poster.
import { readFileSync } from 'node:fs';

export function apiVersion() {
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
  const hint =
    res.status === 401
      ? ' The access token is missing or expired (they last 60 days): generate a new one and update the LINKEDIN_ACCESS_TOKEN secret.'
      : res.status === 403
        ? ' The token is not allowed to post for this page: it needs w_organization_social from a page admin (Community Management API).'
        : '';
  throw new Error(`${what} failed: HTTP ${res.status} ${body}${hint}`);
}

// Posts go to a company page only (owner instruction, Dec 2026): never to a personal profile.
export function companyAuthor() {
  const author = process.env.LINKEDIN_AUTHOR || '';
  if (!/^urn:li:organization:\d+$/.test(author)) {
    throw new Error('LINKEDIN_AUTHOR must be the company page, as urn:li:organization:<number>. The bot never posts to a personal profile (see scripts/linkedin/README.md).');
  }
  if (!process.env.LINKEDIN_ACCESS_TOKEN) throw new Error('Set the LINKEDIN_ACCESS_TOKEN secret (see scripts/linkedin/README.md).');
  return author;
}

// LinkedIn "little text": escape reserved characters, keep #Words as real hashtags.
export function littleText(text) {
  return text
    .split(/(#[\p{L}\p{N}_]+)/u)
    .map((part, i) => (i % 2 ? `{hashtag|\\#|${part.slice(1)}}` : part.replace(/[\\|{}@\[\]()<>#*_~]/g, (c) => `\\${c}`)))
    .join('');
}

// Upload a PNG (kind 'images') or PDF (kind 'documents'); returns the asset URN.
export async function upload(kind, file, author) {
  const init = await fetch(`https://api.linkedin.com/rest/${kind}?action=initializeUpload`, {
    method: 'POST',
    headers: headers({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ initializeUploadRequest: { owner: author } }),
  });
  if (!init.ok) await fail(init, `${kind} upload init`);
  const { value } = await init.json();
  const type = kind === 'documents' ? 'application/pdf' : 'image/png';
  const put = await fetch(value.uploadUrl, {
    method: 'PUT',
    headers: { Authorization: `Bearer ${process.env.LINKEDIN_ACCESS_TOKEN}`, 'Content-Type': type },
    body: readFileSync(file),
  });
  if (!put.ok) await fail(put, `${kind} upload`);
  return value.image || value.document;
}

export async function createPost({ author, text, media }) {
  const body = {
    author,
    commentary: littleText(text),
    visibility: 'PUBLIC',
    distribution: { feedDistribution: 'MAIN_FEED', targetEntities: [], thirdPartyDistributionChannels: [] },
    lifecycleState: 'PUBLISHED',
    isReshareDisabledByAuthor: false,
  };
  if (media) body.content = { media };
  const res = await fetch('https://api.linkedin.com/rest/posts', {
    method: 'POST',
    headers: headers({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(body),
  });
  if (!res.ok) await fail(res, 'Post');
  return res.headers.get('x-restli-id');
}

export async function comment({ author, postUrn, text }) {
  const res = await fetch(`https://api.linkedin.com/rest/socialActions/${encodeURIComponent(postUrn)}/comments`, {
    method: 'POST',
    headers: headers({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ actor: author, object: postUrn, message: { text } }),
  });
  if (!res.ok) await fail(res, 'First comment');
}
