// Turns the caption docs copied from the Drive posting calendar
// (linkedin/transitions-lab/captions-raw/dayNN.md) plus plan.json (day, date, media file)
// into linkedin/transitions-lab/calendar.json, which the poster reads.
//   node scripts/linkedin/build-calendar.mjs
import { readFileSync, writeFileSync, existsSync } from 'node:fs';

const dir = new URL('../../linkedin/transitions-lab/', import.meta.url);
const plan = JSON.parse(readFileSync(new URL('plan.json', dir), 'utf8'));

const RESEARCH = 'https://www.transitionslab.org/research';
const PAPER = (s) => `https://www.transitionslab.org/assets/papers/tlab-2026-report-${s}.pdf`;
const REPORT_URL = {
  '01': PAPER('industry-and-materials'),
  '02': PAPER('e-mobility-and-transport'),
  '03': PAPER('energy-and-water-systems'),
  '04': PAPER('agriculture-and-ecosystems'),
  '05': PAPER('ai-and-digital'),
  '06': PAPER('financial-inclusion'),
};
const MONTHS = { Jan: '01', Feb: '02', Mar: '03', Apr: '04', May: '05', Jun: '06', Jul: '07', Aug: '08', Sep: '09', Oct: '10', Nov: '11', Dec: '12' };

const unescape = (s) => {
  let prev;
  do {
    prev = s;
    s = s.replace(/\\([\\#&*_\[\]().!+\-<>])/g, '$1');
  } while (s !== prev);
  return s;
};

const calendar = plan.map((p) => {
  const raw = readFileSync(new URL(`captions-raw/day${String(p.day).padStart(2, '0')}.md`, dir), 'utf8');
  const [head, captionMd] = raw.split('## Caption (paste this)');
  if (captionMd === undefined) throw new Error(`day ${p.day}: no "## Caption (paste this)" heading`);
  const report = (head.match(/Report: (\d\d)/) || [])[1];
  const check = (head.match(/\*CHECK BEFORE POSTING:([^*]+)\*/) || [])[1]?.trim();

  let firstCommentUrl = null;
  let n = 0;
  const paras = captionMd
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => {
      l = unescape(l).replace(/\*\*([^*]+)\*\*/g, '$1');
      // Markdown lists all numbered "1." in the docs: number them in order.
      if (/^1\.\s+/.test(l)) l = l.replace(/^1\.\s+/, `${++n}. `);
      else n = 0;
      if (/first comment/i.test(l)) {
        const m = l.match(/\s*:?\s*<(https?:\/\/[^>]+)>/);
        if (m) {
          firstCommentUrl = m[1];
          l = l.replace(m[0], '');
          if (!/[.!?]$/.test(l)) l += '.';
        } else {
          firstCommentUrl = REPORT_URL[report] || RESEARCH;
        }
      }
      return l.replace(/<(https?:\/\/[^>]+)>/g, '$1');
    });

  const [d, mon, y] = p.date.split(' ');
  const media = new URL(`media/${p.file}`, dir);
  if (!existsSync(media)) throw new Error(`day ${p.day}: media/${p.file} missing`);
  return {
    day: p.day,
    date: `${y}-${MONTHS[mon]}-${d}`,
    title: p.captionTitle.replace(/^Day \d+ - \w+ \d+ \w+ \d+ - CAPTION( v\d+)? - /, '').replace(/ \([^)]*\)$/, ''),
    file: p.file,
    kind: p.file.endsWith('.pdf') ? 'document' : 'image',
    text: paras.join('\n\n'),
    firstComment: firstCommentUrl ? `Read it here: ${firstCommentUrl}` : null,
    ...(check ? { checkBeforePosting: check } : {}),
  };
});

writeFileSync(new URL('calendar.json', dir), JSON.stringify(calendar, null, 2) + '\n');
console.log(`calendar.json: ${calendar.length} posts, ${calendar[0].date} to ${calendar.at(-1).date}`);
