# Who does what

## Everyone, first
- [ ] Accept the GitHub invite, clone the repo, run `npm install`, `npm test` and `npm run dev`
- [ ] Read `docs/OPEN_QUESTIONS.md` and add your own questions before the meeting

## Shivani: team lead, full-stack
**Now**
- [ ] Confirm the Round 2 deadline and rules, then fill in the dates in `docs/ROADMAP.md`
- [ ] Run the feature discussion and write each decision in `docs/OPEN_QUESTIONS.md`
- [ ] Set up the Vercel deployment

**After the discussion:** connect all the parts into one flow, and build the approval step.

## Balakrishnan: backend
**Now**
- [ ] Review the draft data format in `src/lib/state/schema.ts` with the team
- [ ] Compare LLM options (cost, free limits, structured output) and recommend one
- [ ] Draft `POST /api/extract`: client message in, points with quotes out

**After the discussion:** contradiction rules, client replies, and a backup for when the AI fails.

## Silus: frontend
**Now**
- [ ] Sketch the brief screen: request on the left, labelled points on the right
- [ ] Build that screen with sample data, so it does not wait for the backend
- [ ] Choose colours, fonts and basic components

**After the discussion:** the bad preview and the client screens.

## Sandeep: AI and agent
**Now**
- [ ] Collect 20 varied website requests to use as test data
- [ ] Write the expected confirmed, unclear and missing points for the first five
- [ ] Draft the extraction prompt and try it on those five

**After the discussion:** the Auto-Suggest Agent and the choice of preview flaws.
