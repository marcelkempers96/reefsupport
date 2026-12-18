// One-time helper: gets a LinkedIn access token and your author URN.
// Run on your own computer (it opens a local callback on port 8765):
//   LINKEDIN_CLIENT_ID=... LINKEDIN_CLIENT_SECRET=... npm run linkedin:auth
//   add --org to ask for company-page posting (needs the Community Management API product)
import { createServer } from 'node:http';
import { randomBytes } from 'node:crypto';

const id = process.env.LINKEDIN_CLIENT_ID;
const secret = process.env.LINKEDIN_CLIENT_SECRET;
if (!id || !secret) {
  console.error('Set LINKEDIN_CLIENT_ID and LINKEDIN_CLIENT_SECRET from your LinkedIn app (Auth tab).');
  process.exit(1);
}
const org = process.argv.includes('--org');
const redirect = 'http://localhost:8765/callback';
const scope = org ? 'w_organization_social r_organization_social' : 'openid profile w_member_social';
const state = randomBytes(12).toString('hex');
const authUrl = `https://www.linkedin.com/oauth/v2/authorization?${new URLSearchParams({ response_type: 'code', client_id: id, redirect_uri: redirect, scope, state })}`;

console.log(`\nOpen this link, sign in and allow access:\n\n${authUrl}\n`);

const server = createServer(async (req, res) => {
  const u = new URL(req.url, redirect);
  if (u.pathname !== '/callback') return res.end();
  if (u.searchParams.get('state') !== state) return res.end('State mismatch, try again.');
  if (u.searchParams.get('error')) {
    res.end(`LinkedIn refused: ${u.searchParams.get('error_description')}`);
    return server.close();
  }
  const tok = await fetch('https://www.linkedin.com/oauth/v2/accessToken', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'authorization_code', code: u.searchParams.get('code'), redirect_uri: redirect, client_id: id, client_secret: secret }),
  }).then((r) => r.json());
  if (!tok.access_token) {
    res.end('Token exchange failed, see terminal.');
    console.error(tok);
    return server.close();
  }
  let author = 'urn:li:organization:<the number in your company page admin URL>';
  if (!org) {
    const me = await fetch('https://api.linkedin.com/v2/userinfo', { headers: { Authorization: `Bearer ${tok.access_token}` } }).then((r) => r.json());
    author = `urn:li:person:${me.sub}`;
  }
  const expires = new Date(Date.now() + tok.expires_in * 1000).toISOString().slice(0, 10);
  console.log(`\nAdd these as GitHub repository secrets (Settings > Secrets and variables > Actions):\n`);
  console.log(`LINKEDIN_ACCESS_TOKEN = ${tok.access_token}`);
  console.log(`LINKEDIN_AUTHOR       = ${author}`);
  console.log(`\nThe token expires on ${expires}. Run this again before then.\n`);
  res.end('Done. Go back to the terminal.');
  server.close();
});
server.listen(8765);
