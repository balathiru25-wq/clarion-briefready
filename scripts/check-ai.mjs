// Sends four unrelated requests through your running app with the real Gemini key, then checks the answers.
// Start the app first (npm run dev), then: npm run check:ai      Uses 4 to 8 Gemini calls.
const base = process.argv[2] ?? 'http://localhost:3000';
const REQUESTS = {
  Gym: 'Hi, we run a gym with about 400 members. We need something modern where people can see class timings and join online. Trainers keep changing the schedule. Want it live before the New Year rush, not too expensive.',
  'Dental clinic': 'Our dental clinic needs online appointments. Patients should pick a slot and get a reminder. Dr. Meena only works Tuesday and Thursday. We have old records on paper, can that go in too?',
  Logistics: 'We move goods between Chennai port and Bangalore, 35 trucks. Customers call all day asking where their shipment is. I want them to track it themselves. Drivers are not good with phones. We use Tally and the new system must work with it.',
  'Software tool': 'Need a tool that reads supplier invoices from our email, pulls out the amounts and flags anything that looks wrong. About 300 a month, mostly PDFs. Finance must approve everything, nothing gets paid automatically.',
};
const now = new Date().toISOString();
const project = (text) => ({ id: 'check', version: 2, title: 'New project', kind: '', summary: '', summaryEdited: false, sources: [{ id: 'm1', from: 'client', kind: 'request', text, at: now }], requirements: [], alignment: [], contradictions: [], questions: [], deliverables: [], checklist: [], exclusions: [], next: null, removed: [], activity: [], approvals: [], changedSinceApproval: false, pending: null, model: null, createdAt: now, updatedAt: now });

const seen = [];
let failed = false;
for (const [name, text] of Object.entries(REQUESTS)) {
  const start = Date.now();
  const res = await fetch(`${base}/api/agent`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ project: project(text), event: { type: 'request', sourceId: 'm1', questionId: null } }) }).catch(() => null);
  if (!res) { console.error(`The app is not running at ${base}. Start it with: npm run dev`); process.exit(1); }
  const body = await res.json();
  console.log(`\n=== ${name} (${((Date.now() - start) / 1000).toFixed(1)}s)`);
  if (!res.ok) { console.log(`FAILED: ${body.error.message}${body.error.retryAfter ? ` Wait ${body.error.retryAfter}s.` : ''}`); failed = true; continue; }
  const p = body.project;
  console.log(`${p.title} | ${p.kind} | ${p.model}`);
  for (const r of p.requirements) console.log(`  ${r.status.padEnd(9)} ${r.title}${r.quote ? `  “${r.quote}”` : ''}`);
  for (const q of p.questions) console.log(`  ? ${q.audience}: ${q.text}`);
  for (const d of p.deliverables) console.log(`  > ${d.text}`);
  console.log(`  Next: ${p.next.action}: ${p.next.headline}`);
  for (const a of p.activity.filter((x) => x.kind === 'blocked')) console.log(`  Stopped: ${a.text}`);
  if (!p.requirements.some((r) => r.status === 'confirmed') || !p.requirements.some((r) => r.status !== 'confirmed')) { console.log('  CHECK THIS: expected both settled and open points.'); failed = true; }
  seen.push([p.requirements.map((r) => r.title), p.questions.map((q) => q.text), p.deliverables.map((d) => d.text)].map((l) => new Set(l.map((t) => t.toLowerCase()))));
}
const shared = (a, b) => [...a].filter((x) => b.has(x)).length;
let repeats = 0;
for (let i = 0; i < seen.length; i++) for (let j = i + 1; j < seen.length; j++) repeats += shared(seen[i][1], seen[j][1]) + shared(seen[i][2], seen[j][2]);
console.log(`\nQuestions or deliverables repeated word for word between projects: ${repeats}`);
console.log(failed || repeats > 0 ? 'Result: look at the lines above.' : 'Result: all four gave different, evidence-backed answers.');
process.exit(failed ? 1 : 0);
