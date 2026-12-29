// Requests that are easy to misread, with mocked AI answers that get them wrong. Whatever the AI says, nothing the client did not ask for may count as confirmed.
import { describe, expect, it } from "vitest";
import { applyBrief, takeTurn } from "@/lib/agent/apply";
import { checkBrief, checkTurn } from "@/lib/agent/check";
import { TurnOutput } from "@/lib/agent/contract";
import { basis } from "@/lib/agent/interaction";
import { approve, reword } from "@/lib/agent/propose";
import { briefMarkdown } from "@/lib/export/text";
import { checkInvestigation } from "@/lib/investigate/check";
import { blankProject, pendingProposals, type Message, type Project } from "@/lib/state/project";
import { unsupported } from "@/lib/validation/claims";
import { correctedBy, doubtAbout } from "@/lib/validation/meaning";

let n = 0;
const stamp = { newId: () => `id${++n}`, now: "2026-12-29T10:00:00.000Z" };
const said = (id: string, text: string, over: Partial<Message> = {}): Message => ({ id, kind: "request", text, at: stamp.now, ...over });
const begin = (text: string, over: Partial<Project> = {}): Project => ({ ...blankProject("p", stamp.now), messages: [said("m1", text)], pending: "request", ...over });
const reply = (p: Project, id: string, text: string, over: Partial<Message> = {}): Project => ({ ...p, messages: [...p.messages, said(id, text, { kind: "reply", ...over })], pending: "reply" });
const found = (topic: string, quote: string, over: object = {}) => ({ topic, category: "scope", text: quote, status: "confirmed", quote, why: "", nature: "requirement", relation: "answers", impact: "", ...over });
const answer = (over: object) => TurnOutput.parse({ title: "T", reply: "", found: [], gaps: [], mismatches: [], questions: [], suggestions: [], next: { action: "write_brief", reason: "" }, ...over });
const check = (p: Project, over: object) => checkTurn(p, answer(over));
const turn = (p: Project, event: "request" | "reply", over: object) => takeTurn(p, event, check(p, over).output, stamp);
const only = (text: string, topic: string, quote: string, over: object = {}) => check(begin(text), { found: [found(topic, quote, over)] }).output.found[0];
const wanted = (p: Project) => p.facts.filter((f) => f.status === "confirmed" && f.nature === "requirement").map((f) => f.text);

describe("what the client rules out", () => {
  it("“No online payments.” is an exclusion, even when the AI calls it a wish", () => {
    const p = turn(begin("I need a menu for my cafe. No online payments."), "request", { found: [found("menu", "I need a menu for my cafe"), found("payments", "online payments", { text: "Online payments" })] });
    expect(wanted(p)).toEqual(["I need a menu for my cafe"]);
    expect(p.facts.find((f) => f.topic === "payments")).toMatchObject({ nature: "exclusion", status: "confirmed", text: "No online payments", quote: "No online payments" });
  });
  it.each(["login", "payments", "chat"])("a “no” covers the whole list: %s", (item) => expect(doubtAbout("We don't need login, payments or chat. We need photos.", item, item)).toBe("negated"));
  it("but not what comes after it", () => {
    expect(doubtAbout("We don't need login, payments or chat. We need photos.", "photos", "Photos")).toBeNull();
    expect(doubtAbout("No login, but we need chat and photos", "chat", "Chat")).toBeNull();
  });
  it.each(["Finish no later than 10 March", "No more than 40 chairs", "Don't forget the logo"])("is not misled by “%s”", (s) => expect(doubtAbout(s, s, s.replace(/^(Finish no|No|Don't)/, ""))).toBeNull());
  it("an exclusion the client never made is not confirmed", () => {
    expect(only("We want delivery on Sundays", "delivery", "delivery", { nature: "exclusion", text: "No delivery" })).toMatchObject({ status: "unclear" });
    expect(only("Only indoor plants please", "outdoor", "Only indoor plants", { nature: "exclusion", text: "Only indoor plants" })).toMatchObject({ status: "confirmed" });
  });
});

describe("corrections", () => {
  const text = "We need it by 20 March. Actually, make it 10 March.";
  it("the corrected date is never confirmed", () => {
    const { output, problems } = check(begin(text), { found: [found("deadline", "by 20 March", { category: "timeline" })], details: [{ label: "Deadline", value: "20 March", quote: "by 20 March" }] });
    expect(output.found[0]).toMatchObject({ status: "unclear" });
    expect(output.found[0].why).toContain("make it 10 March");
    expect(output.details).toEqual([]);
    expect(problems).toHaveLength(1);
  });
  it("the new date is, and both stay in the client's message", () => {
    const p = turn(begin(text), "request", { found: [found("deadline", "make it 10 March", { category: "timeline", text: "Finished by 10 March" }), found("old-deadline", "by 20 March", { category: "timeline", nature: "exclusion", text: "Not 20 March" })] });
    expect(wanted(p)).toEqual(["Finished by 10 March"]);
    expect(p.facts.find((f) => f.topic === "old-deadline")).toMatchObject({ status: "confirmed", nature: "exclusion" });
    expect(p.messages[0].text).toBe(text);
  });
  it("works for counts, and leaves other figures alone", () => {
    expect(correctedBy("24 robes please. Sorry, 30 robes.", "24 robes", "24 robes")).toBe("30 robes");
    expect(correctedBy("24 robes please. Actually we also need 3 banners.", "24 robes", "24 robes")).toBeNull();
    expect(correctedBy("Draft by 3 March. Budget is 20k.", "by 3 March", "Draft by 3 March")).toBeNull();
  });
  it("a later message replaces the saved date only after approval, and the old words stay on record", () => {
    let p = turn(begin("We need it by 20 March."), "request", { found: [found("deadline", "by 20 March", { category: "timeline" })] });
    p = turn(reply(p, "m2", "Actually, make it 10 March."), "reply", { found: [found("deadline", "make it 10 March", { category: "timeline", relation: "corrects" })] });
    expect(wanted(p)).toEqual(["by 20 March"]);
    p = approve(p, pendingProposals(p)[0].id, stamp);
    expect(wanted(p)).toEqual(["make it 10 March"]);
    expect(p.messages.map((m) => m.id)).toEqual(expect.arrayContaining(["m1", "m2"]));
    expect(p.agent.proposals[0].before?.quote).toBe("by 20 March");
  });
});

describe("what belongs to someone else", () => {
  it.each(["My friend's website has online ordering.", "My friend has a website. It has online ordering."])("“%s” asks for nothing", (s) => expect(only(s, "ordering", "online ordering", { text: "Online ordering" })).toMatchObject({ status: "unclear" }));
  it("a comparison is not a specification", () => {
    expect(only("Make it like Zomato", "style", "like Zomato", { text: "Restaurant listings with reviews" })).toMatchObject({ status: "unclear", text: "like Zomato" });
    expect(only("I would like a wooden bench", "bench", "I would like a wooden bench")).toMatchObject({ status: "confirmed" });
  });
});

describe("wishes that are not decided", () => {
  it.each([["Maybe add login later.", "login"], ["Login, maybe.", "Login"], ["Online booking. Not sure yet.", "Online booking"], ["We will add a shop later", "a shop"], ["maybe login, chat and reviews", "chat"], ["The blog can wait", "The blog"], ["Online payment, not now", "Online payment"], ["Can we have login? Actually no.", "login"], ["I was thinking a blog", "a blog"]])("“%s” does not confirm %s", (s, quote) => expect(only(s, "x", quote)).toMatchObject({ status: "unclear" }));
  it.each([
    ["Hi, I need a modern website for my bakery, quickly if possible.", "website for my bakery"], ["Budget is ₹25,000 and we open on 3 March.", "₹25,000"], ["Hi! How are you? I want 40 lunch boxes, no nuts.", "40 lunch boxes"],
    ["My sister is getting married. I need 200 invitation cards.", "200 invitation cards"], ["Do we need a permit? Please paint the gate green.", "paint the gate green"], ["If it rains we move indoors. Book a hall for 80 people.", "a hall for 80 people"],
    ["Not a wedding, a birthday party for 30 kids", "a birthday party for 30 kids"], ["no login, just a contact form and a map", "a contact form"], ["I might be late on calls, but the poster must be A3", "poster must be A3"], ["We don't have a website now. We need one with a menu.", "one with a menu"],
  ])("a clear wish next to other talk stays clear: %s", (s, quote) => expect(doubtAbout(s, quote, quote)).toBeNull());
  it("a condition the claim leaves out holds it back", () => {
    expect(only("If we win the grant, add a second stage", "stage", "add a second stage")).toMatchObject({ status: "unclear" });
    expect(only("Send an SMS if the order is late", "sms", "Send an SMS if the order is late")).toMatchObject({ status: "confirmed" });
  });
  it("a question is not a request", () => {
    expect(only("How much does express delivery cost?", "delivery", "express delivery")).toMatchObject({ status: "unclear" });
    expect(only("Can you build a tree house?", "house", "build a tree house")).toMatchObject({ status: "confirmed" });
  });
});

describe("“yes” and “no”", () => {
  const p = () => turn(begin("I want something modern for the hall"), "request", { found: [found("style", "something modern", { status: "unclear", why: "Many looks are modern." })] });
  it("a “yes” to no particular question confirms nothing", () => {
    const { output, problems } = check(reply(p(), "m2", "Yes"), { found: [found("lights", "Yes", { text: "Ceiling lights" })] });
    expect(output.found).toEqual([]);
    expect(problems).toHaveLength(1);
  });
  it("nor does it turn older vague words into a decision", () => expect(check(reply(p(), "m2", "Yes"), { found: [found("style", "something modern", { text: "Modern style" })] }).output.found.filter((f) => f.status === "confirmed")).toEqual([]));
  it("an answer means only what was asked", () => {
    const asked = (text: string, question: string) => reply(p(), "m2", text, { kind: "answer", context: question });
    expect(check(asked("yes", "Do you need delivery?"), { found: [found("delivery", "yes", { text: "Delivery with live tracking" })] }).output.found[0].text).toBe("Do you need delivery? Yes");
    expect(check(asked("yes", "Do you need delivery?"), { found: [found("delivery", "yes", { text: "Needs delivery" })] }).output.found[0]).toMatchObject({ text: "Needs delivery", status: "confirmed" });
    expect(check(asked("no", "Do you need delivery?"), { found: [found("delivery", "no", { text: "Delivery" })] }).output.found[0]).toMatchObject({ nature: "exclusion", text: "Do you need delivery? No" });
  });
});

describe("the freelancer's reading against the client's words", () => {
  const p = begin("We need 40 chairs by 10 March. No armrests.", { interpretation: "I will make 60 chairs by 10 March with armrests and cup holders." });
  const match = (freelancerQuote: string, clientQuote: string) => ({ topic: "t", freelancerQuote, clientQuote });
  it("real agreement is kept", () => expect(check(p, { matches: [match("by 10 March", "by 10 March")] }).output.matches).toHaveLength(1));
  it.each([["60 chairs", "40 chairs"], ["with armrests", "No armrests"]])("“%s” against “%s” is a contradiction, even if the AI calls it a match", (mine, theirs) => {
    const { output } = check(p, { matches: [match(mine, theirs)] });
    expect(output.matches).toEqual([]);
    expect(output.mismatches).toMatchObject([{ kind: "contradiction", freelancerQuote: mine, clientQuote: theirs }]);
  });
  it("an assumption never becomes a client requirement", () => {
    const { output } = check(p, { found: [found("chairs", "40 chairs", { text: "40 chairs with cup holders" })], mismatches: [{ kind: "unsupported_assumption", topic: "holders", freelancerQuote: "cup holders", clientQuote: "", otherClientQuote: "", explanation: "", severity: "important" }] });
    expect(output.found[0].text).toBe("40 chairs");
    expect(output.mismatches.map((m) => m.kind)).toEqual(["unsupported_assumption"]);
  });
  it("rewording a proposal beyond the client's words no longer confirms it", () => {
    let q = turn(begin("We need chairs."), "request", { found: [found("chairs", "We need chairs")] });
    q = turn(reply(q, "m2", "Make them oak."), "reply", { found: [found("wood", "Make them oak", { text: "Oak chairs" })] });
    const [x] = pendingProposals(q);
    expect(pendingProposals(reword(q, x.id, "Chairs made of oak", stamp))[0].fact.status).toBe("confirmed");
    expect(pendingProposals(reword(q, x.id, "Oak chairs with brass wheels", stamp))[0].fact.status).toBe("unclear");
  });
});

describe("Tamil and English together", () => {
  const text = "Enoda bakery ku website venum, online payment venam. Delivery option paakalam, menu page venum";
  it.each([["online payment", "negated"], ["Delivery option", "uncertain"], ["website venum", null], ["menu page venum", null]] as const)("%s: %s", (quote, doubt) => expect(doubtAbout(text, quote, quote)).toBe(doubt));
  it.each([["ஆன்லைன் பேமெண்ட் வேண்டாம்", "ஆன்லைன் பேமெண்ட்", "negated"], ["ஒருவேளை டெலிவரி", "டெலிவரி", "uncertain"], ["login theriyala", "login", "uncertain"], ["shayad logo bhi", "logo", "uncertain"], ["எனக்கு வலைத்தளம் வேண்டும்", "வலைத்தளம்", null]] as const)("%s", (s, quote, doubt) => expect(doubtAbout(s, quote, quote)).toBe(doubt));
  it("a reading the code cannot compare is shown in the client's own words", () => expect(only("எனக்கு வலைத்தளம் வேண்டும்", "site", "வலைத்தளம் வேண்டும்", { text: "A website with a shop" }).text).toBe("வலைத்தளம் வேண்டும்"));
});

describe("several requirements in one sentence", () => {
  it("separate things become separate points, each with its own words", () => {
    const { output } = check(begin("I need a logo, a menu board and two banners by 5 May."), { found: [found("work", "I need a logo, a menu board and two banners by 5 May")] });
    expect(output.found.map((f) => [f.topic, f.text, f.quote])).toEqual([["work", "A logo", "a logo"], ["work-2", "A menu board", "a menu board"], ["work-3", "Two banners by 5 May", "two banners by 5 May"]]);
  });
  it("one thing with several properties stays one point", () => expect(check(begin("I need a black, white and gold sign"), { found: [found("sign", "a black, white and gold sign")] }).output.found).toHaveLength(1));
  it("one undecided part holds the whole claim back", () => {
    expect(only("We need a stage. Maybe lights too.", "event", "We need a stage. Maybe lights too", { text: "Stage and lights" })).toMatchObject({ status: "unclear" });
    expect(only("We need a stage. Maybe lights too.", "event", "We need a stage. Maybe lights too", { text: "Needs a stage" })).toMatchObject({ status: "confirmed" });
  });
});

describe("claims in any field", () => {
  it.each([
    ["Please restring my grandfather's sitar and fix the crack near the bridge", "Restring the sitar and fix the crack near the bridge"],
    ["We need subtitles in Malayalam for a 40 minute film about beekeepers", "Malayalam subtitles for a 40 minute film about beekeepers"],
    ["Survey our 12 acre coffee estate with a drone before the monsoon", "Drone survey of the 12 acre coffee estate before the monsoon"],
  ])("a fair summary is kept: %s", (source, text) => expect(only(source, "work", source, { text })).toMatchObject({ status: "confirmed", text }));
  it.each([
    ["Budget is ₹25,000", "Budget of $25,000", ["$"]],
    ["Login for staff", "Secure login for staff", ["secure"]],
    ["Restring my sitar", "Restring the sitar with bronze strings", ["bronze", "strings"]],
    ["Survey our coffee estate with a drone", "Drone survey with thermal imaging", ["thermal", "imaging"]],
    ["24 robes for 30 singers", "30 robes for 24 singers", ["30 robes", "24 singers"]],
    ["Bread for the fair", "Bread for the fair delivered within 2 hours", ["2 hours"]],
  ])("an addition is seen: %s / %s", (source, claim, words) => expect(unsupported(claim, source).join(" ")).toContain(words[0]));
  it("words from a part the client did not want or decide cannot support a claim", () => expect(only("We sell cakes. Maybe delivery later. No payments.", "cakes", "We sell cakes", { text: "Cakes with delivery and payments" }).text).toBe("We sell cakes"));
  it("a limit on an amount is not dropped", () => expect(only("Budget is 25k per person", "budget", "25k", { category: "budget", text: "25k" }).text).toBe("Budget is 25k per person"));
  it("the cover sheet holds only decided values", () => expect(check(begin("Wedding for 120 guests. Maybe in Goa."), { details: [{ label: "Guests", value: "120 vegetarian guests", quote: "120 guests" }, { label: "Place", value: "Goa", quote: "in Goa" }] }).output.details).toMatchObject([{ label: "Guests", value: "120 guests" }]));
  it("an investigation cannot add anything either", () => {
    const p = turn(begin("Robes for the choir. Use cotton."), "request", { found: [found("robes", "Robes for the choir")], gaps: [{ topic: "fabric", category: "scope", text: "Fabric", importance: "important", why: "" }] });
    const { output } = checkInvestigation(p, { resolved: [{ topic: "fabric", text: "Organic cotton with silk lining", quote: "Use cotton" }], triage: [], alternatives: [], features: [], doubts: [], inferences: [] });
    expect(output.resolved[0].text).toBe("Use cotton");
  });
});

describe("the brief", () => {
  const p = turn(begin("We need a booking page for our clinic and 200 printed leaflets. No online payments. Maybe a chat later."), "request", {
    found: [found("booking", "a booking page for our clinic", { text: "Booking page for the clinic" }), found("leaflets", "200 printed leaflets"), found("payments", "No online payments", { nature: "exclusion" }), found("chat", "Maybe a chat later", { status: "unclear" })],
  });
  const item = (text: string, ...topics: string[]) => ({ text, topics });
  const write = (over: object) => checkBrief(p, { overview: "", deliverables: [], acceptance: [], ...over });
  it("keeps the valid part of a deliverable and drops what was added to it", () => {
    expect(write({ deliverables: [item("Booking page with live chat and loyalty points", "booking")] }).deliverables).toEqual([item("Booking page for the clinic", "booking")]);
    expect(write({ deliverables: [item("Booking page for the clinic", "booking"), item("500 printed leaflets", "leaflets")] }).deliverables.map((i) => i.text)).toEqual(["Booking page for the clinic", "200 printed leaflets"]);
  });
  it.each(["Booking page loads in under 2 seconds", "Booking page built with React", "Booking page ready by 5 May", "Patients can pay online on the booking page"])("never promises “%s”", (text) => expect(write({ acceptance: [item(text, "booking")] }).acceptance).toEqual([item("Booking page for the clinic", "booking")]));
  it("keeps plain checks", () => expect(write({ acceptance: [item("The client can open the booking page", "booking"), item("Count the printed leaflets: there are 200", "leaflets")] }).acceptance.map((i) => i.text)).toEqual(["The client can open the booking page", "Count the printed leaflets: there are 200"]));
  it("removes invented sentences from the overview", () => {
    expect(write({ overview: "The clinic needs a booking page and 200 printed leaflets. It will use a secure mobile app. Online payments are not included." }).overview).toBe("The clinic needs a booking page and 200 printed leaflets. Online payments are not included.");
    expect(write({ overview: "A world-class platform with online payments." }).overview).toBe("The client asked for: Booking page for the clinic; 200 printed leaflets.");
  });
  it("keeps open decisions visible, and says when it is older than the project", () => {
    const written = applyBrief(p, write({ overview: "The clinic needs a booking page." }), stamp);
    expect(briefMarkdown(written)).toMatch(/## To be confirmed[\s\S]*Maybe a chat later/);
    expect(briefMarkdown(written)).not.toContain("Outdated");
    expect(briefMarkdown({ ...written, revision: written.revision + 1 })).toContain("Outdated draft");
  });
  it("an answer about an older state is recognised", () => expect(basis(reply(p, "m9", "One more thing"))).not.toBe(basis(p)));
});
