// Posts the Transitions Lab posting calendar (linkedin/transitions-lab/calendar.json)
// to the company page: one post per run, the oldest one whose date has come and that
// posted.json does not list yet. PDFs go up as document (carousel) posts, PNGs as
// image posts, and the report link goes in the first comment where the caption says so.
//
//   node scripts/linkedin/calendar.mjs --preview       show what is queued, post nothing
//   node scripts/linkedin/calendar.mjs                 post the next due item
//   node scripts/linkedin/calendar.mjs --only day-11   post that day now (also approves a CHECK item)
//   --wait-until 09:00                                 sleep until that Amsterdam time first (max 40 min)
import { readFileSync, writeFileSync } from 'node:fs';
import { companyAuthor, upload, createPost, comment } from './api.mjs';

const dir = new URL('../../linkedin/transitions-lab/', import.meta.url);
const calendar = JSON.parse(readFileSync(new URL('calendar.json', dir), 'utf8'));
const postedFile = new URL('posted.json', dir);
const posted = JSON.parse(readFileSync(postedFile, 'utf8'));

const args = process.argv.slice(2);
const arg = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : null);
const ONLY = arg('--only');
const PREVIEW = args.includes('--preview');

const amsterdam = (d = new Date()) => {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Amsterdam', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
      .formatToParts(d)
      .map((x) => [x.type, x.value]),
  );
  return { date: `${p.year}-${p.month}-${p.day}`, minutes: Number(p.hour) * 60 + Number(p.minute) };
};

const key = (item) => `day-${String(item.day).padStart(2, '0')}`;
const today = amsterdam().date;
const queue = calendar.filter((i) => !posted[key(i)]);

if (PREVIEW) {
  for (const i of queue) {
    console.log(`=== ${key(i)} ${i.date} ${i.kind}: ${i.file}${i.checkBeforePosting ? `\n!!! CHECK BEFORE POSTING: ${i.checkBeforePosting}` : ''}\n${i.text}\n--- first comment: ${i.firstComment || '(none)'}\n`);
  }
  console.log(`${queue.length} of ${calendar.length} not posted yet; ${queue.filter((i) => i.date <= today).length} due today or earlier.`);
  process.exit(0);
}

const item = ONLY ? queue.find((i) => key(i) === ONLY) : queue.find((i) => i.date <= today);
if (ONLY && !item) throw new Error(`${ONLY} is not in the calendar or was already posted.`);
if (!item) {
  console.log(`Nothing due today (${today}). Next: ${queue[0] ? `${key(queue[0])} on ${queue[0].date}` : 'calendar finished'}.`);
  process.exit(0);
}
const author = companyAuthor(); // only checked once something is due, so quiet days need no setup
if (item.date < today) console.log(`Note: ${key(item)} was planned for ${item.date} and is posted late, keeping the calendar order.`);
if (item.checkBeforePosting && !ONLY) {
  console.error(`${key(item)} is marked CHECK BEFORE POSTING: ${item.checkBeforePosting}\nCheck the text in linkedin/transitions-lab/calendar.json, then post it from the Actions tab with "only" = ${key(item)}.`);
  process.exit(1);
}

const wait = arg('--wait-until');
if (wait && !ONLY) {
  const [h, m] = wait.split(':').map(Number);
  const ms = (h * 60 + m - amsterdam().minutes) * 60_000;
  if (ms > 0 && ms <= 40 * 60_000) {
    console.log(`Waiting ${Math.round(ms / 60_000)} min until ${wait} Amsterdam time.`);
    await new Promise((r) => setTimeout(r, ms));
  }
}

const file = new URL(`media/${item.file}`, dir);
const assetUrn = await upload(item.kind === 'document' ? 'documents' : 'images', file, author);
const media = item.kind === 'document' ? { id: assetUrn, title: item.title } : { id: assetUrn, altText: item.title };
const postUrn = await createPost({ author, text: item.text, media });
posted[key(item)] = { urn: postUrn, date: amsterdam().date };
writeFileSync(postedFile, JSON.stringify(posted, null, 2) + '\n');
console.log(`Posted ${key(item)} (${item.title}) as ${postUrn}`);

if (item.firstComment) {
  // Document uploads are processed asynchronously; give LinkedIn a moment before commenting.
  await new Promise((r) => setTimeout(r, 10_000));
  try {
    await comment({ author, postUrn, text: item.firstComment });
    posted[key(item)].comment = true;
    writeFileSync(postedFile, JSON.stringify(posted, null, 2) + '\n');
    console.log('Added the link as the first comment.');
  } catch (e) {
    console.error(`The post is up, but the first comment failed; add it by hand: ${item.firstComment}\n${e.message}`);
    process.exitCode = 1;
  }
}
