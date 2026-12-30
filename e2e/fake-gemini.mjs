// Stands in for Gemini on this computer. Its answers repeat the mistakes seen on the live site, so the tests show that the app corrects them.
// Words in the client's text choose a behaviour: SLOWREAD waits, HANGMAIN never answers on the main model, BUSYALL refuses everywhere.
import { createServer } from "node:http";

const found = (topic, quote, over = {}) => ({ topic, category: "feature", text: quote, status: "confirmed", quote, why: "", nature: "requirement", relation: "answers", impact: "", sameWords: [], ...over });
const gap = (topic, category, text) => ({ topic, category, text, importance: "important", why: "It changes the work." });
const question = (topic, text, options) => ({ topic, question: text, why: "It changes the work.", risk: "A wrong guess means doing it again.", importance: "important", options: options.map((label) => ({ label, consequence: "" })) });
const turn = (over) => ({ title: "", kind: "", details: [], reply: "", found: [], gaps: [], mismatches: [], matches: [], questions: [], undecided: [], suggestions: [], next: { action: "ask_client", reason: "Some points are open." }, ...over });

function readTurn(input) {
  const texts = input.clientMessages.map((m) => m.text);
  const last = texts.at(-1);
  const all = texts.join("\n");
  const has = (s, over) => (all.includes(s) ? [over] : []);
  const reading = input.freelancerReading ?? "";
  const mismatches = reading.includes("online booking") ? [{ kind: "contradiction", topic: "online-booking", freelancerQuote: "online booking", clientQuote: "No online booking", otherClientQuote: "", explanation: "You plan online booking. The client does not want it.", consequence: "Work nobody asked for.", severity: "blocker" }] : [];
  if (texts.length === 1 || !input.facts.length) {
    if (!all.includes("North Star")) return turn({ title: "", found: [found("request", last.split(/[.!?\n]/)[0].slice(0, 200))], gaps: [gap("deadline", "timeline", "When it is needed")], questions: [question("deadline", "When do you need it?", ["This month", "Next month"])], mismatches });
    return turn({
      title: "North Star Badminton page", kind: "Website", reply: "The page and its limits are clear.",
      found: [
        found("page", "a single mobile-friendly page", { category: "scope", text: "A single mobile-friendly page" }),
        found("coaching-hours", "Show coaching hours", { category: "content" }),
        found("whatsapp-enquiry", "a WhatsApp enquiry button", { text: "A WhatsApp enquiry button" }),
        found("online-booking", "No online booking", { nature: "exclusion", text: "No online booking" }),
        found("payments", "No online booking or payments", { nature: "exclusion", text: "No payments" }),
        found("target-audience", "for North Star Badminton in Chennai", { category: "audience" }), // the business is not its audience
      ], // the gallery and the budget are forgotten on purpose
      gaps: [gap("completion-date", "timeline", "When the page must be ready"), gap("text-ownership", "content", "Who writes the text"), gap("photo-source", "content", "Who supplies the photos")],
      questions: [question("completion-date", "When should the page be ready?", ["In January", "In March"]), question("text-ownership", "Who will write the text?", ["We will", "You will"])],
      details: [{ label: "Place", value: "Chennai", quote: "Chennai" }, { label: "Audience", value: "North Star Badminton", quote: "North Star Badminton" }],
      mismatches,
      draft: { overview: "A single mobile-friendly page.", deliverables: [{ text: "A single mobile-friendly page", topics: ["page"] }, { text: "Coaching hours", topics: ["coaching-hours"] }, { text: "A WhatsApp enquiry button", topics: ["whatsapp-enquiry"] }], acceptance: [{ text: "The WhatsApp enquiry button opens", topics: ["whatsapp-enquiry"] }] },
    });
  }
  const left = input.facts.filter((f) => f.status === "missing").map((f) => f.topic);
  return turn({
    reply: "The reply was read.",
    found: [
      ...has("Launch by 15 March 2027", found("completion-date", "Launch by 15 March 2027", { category: "timeline" })),
      ...has("We will provide all photos and text", found("text-ownership", "We will provide all photos and text", { category: "content" })),
      ...(/leave the gallery out/i.test(last) ? [found("gallery", last.match(/leave the gallery out(?: of this version)?/i)[0], { nature: "exclusion", text: "No gallery", relation: "adds" })] : []),
    ],
    gaps: left.filter((t) => t === "photo-source").map((t) => gap(t, "content", "Who supplies the photos")),
    mismatches,
  });
}

function preview(input) {
  const open = input.openTopics;
  const wrong = { "completion-date": "We have no fixed budget yet", "text-ownership": "Maybe add a gallery later" };
  const flaw = (t) => ({
    topic: t.topic, label: t.topic.replaceAll("-", " "), part: "card", quote: wrong[t.topic] ?? t.quote ?? "", bad: `Our guess for ${t.topic.replaceAll("-", " ")}`,
    why: "The client wants this handled as a luxury brand.", ask: `What about the ${t.topic.replaceAll("-", " ")}?`, options: ["The first way", "The second way"], theme: "bare", screen: "",
  });
  return { surface: "cards", flaws: open.slice(0, 6).map(flaw) };
}

function answer(task, input) {
  if (task === "turn") return readTurn(input);
  if (task === "preview") return preview(input);
  if (task === "investigate") return { resolved: [], doubts: [], inferences: [], alternatives: [], features: input.confirmedFeatures.map((f) => ({ topic: f.topic, meanings: ["one"] })), triage: input.openTopics.map((t) => ({ topic: t.topic, risk: "blocking", handler: "client", affects: ["scope"], reason: "Only they know" })) };
  if (task === "plan") return { opening: "Thanks for the details.", showLine: "Have a look.", nudge: "One thing is still open.", whichPart: "Which part?", decisions: [], items: input.openTopics.map((t) => ({ topic: t.topic, route: "ask", question: `What should we do about the ${t.topic.replaceAll("-", " ")}?`, answer: "open", options: [], covers: [], reason: "" })) };
  if (task === "brief") return { overview: input.confirmedFacts[0].text, deliverables: input.confirmedFacts.map((f) => ({ text: f.text, topics: [f.topic] })), acceptance: [] };
  return { answer: "The client asked for coaching hours.", quotes: ["Show coaching hours"], open: "requirements", action: { type: "none", topic: "", value: "" } };
}

const taskOf = (p) => ("found" in p ? "turn" : "triage" in p ? "investigate" : "opening" in p ? "plan" : "overview" in p ? "brief" : "flaws" in p ? "preview" : "assist");
const calls = [];

createServer(async (req, res) => {
  const send = (status, body) => { res.writeHead(status, { "Content-Type": "application/json" }); res.end(JSON.stringify(body)); };
  if (req.method === "GET") return send(200, calls);
  let raw = "";
  for await (const chunk of req) raw += chunk;
  const body = JSON.parse(raw);
  const text = typeof body.input === "string" ? body.input : JSON.stringify(body.input);
  const format = [body.response_format].flat()[0];
  const task = taskOf(format.schema.properties);
  calls.push({ task, model: body.model, tag: text.match(/\bT[0-9A-F]{8}\b/)?.[0] ?? "" });
  if (text.includes("HANGMAIN") && body.model === "main") return; // never answers
  if (text.includes("BUSYALL")) return send(503, { error: { code: 503, message: "The model is overloaded.", status: "UNAVAILABLE" } });
  if (text.includes("SLOWREAD") && task === "turn") await new Promise((r) => setTimeout(r, 8_000));
  let input = {};
  try { input = JSON.parse(text.split("\n\nYour previous answer:")[0]); } catch { /* the assistant's question is plain text */ }
  const out = JSON.stringify(answer(task, input));
  send(200, { id: "local", object: "interaction", status: "completed", model: body.model, created: new Date().toISOString(), updated: new Date().toISOString(), steps: [{ type: "model_output", content: [{ type: "text", text: out }] }], usage: { total_input_tokens: 1, total_output_tokens: 1 } });
}).listen(Number(process.env.PORT), "127.0.0.1");
