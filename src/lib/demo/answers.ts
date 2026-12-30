// The example project at /demo. What the AI would return for this one sample request was written by hand, and it passes through the same checks, rules and approvals as a real answer.
// Only the page at /demo loads this file. It makes no AI call and never answers for a real project.
import { takeTurn } from "@/lib/agent/apply";
import { checkTurn } from "@/lib/agent/check";
import type { Stamp } from "@/lib/agent/activity";
import type { BriefOutput, TurnOutput } from "@/lib/agent/contract";
import { confirmedRequirements } from "@/lib/agent/propose";
import { applyPreview } from "@/lib/preview/apply";
import { checkPreview } from "@/lib/preview/check";
import type { PreviewOutput } from "@/lib/preview/contract";
import { blankProject, clientMessages, type Project } from "@/lib/state/project";
import { DEMO_ID } from "./mode";

export const REQUEST =
  "Hey, I need a modern website for my bakery. Something like the big brands but simple. Customers should be able to order custom cakes. We need it quickly. Can you finish it before Pongal? We haven't decided the budget yet. We already take orders through WhatsApp.";
export const REPLY = "We only need WhatsApp orders for now. No online payments. We want a clean design with product photos. Before Pongal would be ideal, but the date is flexible.";

type Found = TurnOutput["found"][number];
const found = (topic: string, category: Found["category"], text: string, quote: string, more: Partial<Found> = {}): Found => ({ topic, category, text, status: "confirmed", quote, why: "", nature: "requirement", relation: "answers", impact: "", sameWords: [], ...more });
const vague = (topic: string, category: Found["category"], quote: string, why: string, text = quote) => found(topic, category, text, quote, { status: "unclear", why });
const gap = (topic: string, category: Found["category"], text: string, why: string) => ({ topic, category, text, importance: "important" as const, why });
const question = (topic: string, text: string, why: string, risk: string, options: string[], importance: "blocker" | "important" = "important") => ({ topic, question: text, why, risk, importance, options: options.map((label) => ({ label, consequence: "" })) });

const DELIVERY = gap("delivery", "operations", "Delivery expectations", "Delivering cakes needs areas, times and charges. Pick-up needs none of that.");
const LEFT = {
  likeBrands: question("like-big-brands", "Which big brand do you like, and what do you like about it?", "“Like the big brands” can mean the look, the size or the features.", "You could copy the wrong thing.", ["The clean look", "The photos", "How ordering works"]),
  delivery: question("delivery", "Do you deliver cakes, or do customers pick them up?", "Delivery adds areas, times and charges to the website.", "Customers could order from places you do not serve.", ["Pick-up only", "Delivery nearby", "Both"]),
};

const FIRST: TurnOutput = {
  title: "Bakery website", kind: "Website", details: [], reply: "",
  found: [
    found("website", "scope", "Bakery website", "website for my bakery"),
    found("custom-cakes", "feature", "Customers can order custom cakes", "Customers should be able to order custom cakes"),
    found("whatsapp-orders", "operations", "Orders are taken through WhatsApp today", "We already take orders through WhatsApp", { nature: "practice" }),
    vague("modern", "design", "modern", "Two people would picture a modern website differently."),
    vague("simple", "design", "simple", "Simple to look at, or simple to use? They may not be the same."),
    vague("like-big-brands", "design", "like the big brands", "They did not say which brands, or what they like about them."),
    vague("quickly", "timeline", "We need it quickly", "They are in a hurry but gave no date."),
    vague("exact-deadline", "timeline", "Can you finish it before Pongal?", "This is a question. It does not set a date."),
    vague("budget", "budget", "We haven't decided the budget yet", "They have not settled on an amount."),
  ],
  gaps: [
    gap("ordering-method", "feature", "Preferred ordering method", "They take orders on WhatsApp today, but did not say whether the website should change that."),
    gap("payment-method", "feature", "Payment method", "Online payments need a payment provider, extra pages and testing."),
    DELIVERY,
  ],
  undecided: [],
  mismatches: [], matches: [], suggestions: [],
  questions: [
    question("ordering-method", "Should customers order on the website, or keep ordering through WhatsApp?", "You already take orders on WhatsApp.", "Weeks could go into an ordering system nobody wanted.", ["Keep WhatsApp", "Order on the website", "Both"], "blocker"),
    question("payment-method", "Should customers be able to pay online?", "Online payments need a payment provider, extra pages and testing.", "You could build a checkout they never asked for.", ["No online payments", "Pay the full amount online", "Pay a deposit online"], "blocker"),
    question("exact-deadline", "Is Pongal a fixed deadline, or would you just like it by then?", "A fixed date limits what can be built.", "They could plan a launch you never agreed to.", ["Fixed", "Nice to have"], "blocker"),
    question("modern", "What should the website look and feel like?", "“Modern” and “simple” mean different things to different people.", "The first design could miss completely.", ["Clean and bright", "Warm and homely", "Bold and colourful"]),
    LEFT.likeBrands,
    LEFT.delivery,
  ],
  next: { action: "ask_client", reason: "Ordering, payment and the date change the work, and none of them is settled." },
};

const SECOND: TurnOutput = {
  title: "", kind: "", details: [], reply: "",
  found: [
    found("ordering-method", "feature", "Only WhatsApp orders for now", "We only need WhatsApp orders for now", { impact: "The website needs no ordering system of its own. It leads customers to WhatsApp." }),
    found("payment-method", "feature", "No online payments", "No online payments", { nature: "exclusion", impact: "No checkout and no payment provider to build or test." }),
    found("modern", "design", "A clean design with product photos", "We want a clean design with product photos", { impact: "This says what “modern” means to them, so the first design has a direction." }),
    found("exact-deadline", "timeline", "Before Pongal would be ideal, but the date is flexible", "Before Pongal would be ideal, but the date is flexible", { impact: "Pongal is a wish and not a deadline." }),
  ],
  gaps: [DELIVERY], undecided: [], mismatches: [], matches: [], suggestions: [],
  questions: [LEFT.likeBrands, LEFT.delivery],
  next: { action: "ask_client", reason: "Delivery and the big brands they have in mind are still open." },
};

const item = (name: string, note = "", more: object = {}) => ({ name, note, tag: "", price: "", choices: [], ...more });
/** An early version that obeys every word of the request and still gets the bakery wrong. */
const WRONG: PreviewOutput = {
  surface: "page",
  flaws: [
    { topic: "payment-method", label: "Online checkout", part: "payment", quote: "", bad: "Customers pay online at checkout", why: "Ordering was mentioned, paying never was. A checkout is an easy thing to assume.", ask: "How should customers pay?", options: ["No online payments", "Pay a deposit online"], theme: "corporate", screen: "" },
    { topic: "like-big-brands", label: "Look", part: "look", quote: "like the big brands", bad: "Dark and corporate, like a big chain", why: "“Like the big brands” could mean this.", ask: "What do you like about the big brands?", options: ["The clean look", "The photos"], theme: "corporate", screen: "" },
    { topic: "delivery", label: "Delivery", part: "copy", quote: "", bad: "We deliver every cake to the door", why: "They did not say how a cake gets to the customer.", ask: "How do customers get their cake?", options: ["They pick it up", "Delivery nearby only"], theme: "corporate", screen: "" },
  ],
  layout: {
    heading: "Bakery", style: "corporate", picture: "food", photo: "natural", tone: "ink", accent: "blue", type: "sans", corners: "soft", space: "normal", nav: "none",
    looks: [{ topic: "like-big-brands", option: "The clean look", tone: "light", accent: "plain", style: "minimal" }, { topic: "like-big-brands", option: "The photos", tone: "warm", accent: "red", style: "editorial" }],
    depends: [],
    screens: [{
      name: "Home",
      sections: [
        { kind: "hero", variant: "split", size: "full", title: "Custom cakes, made to order", text: "We deliver every cake to the door", button: "Choose a cake", topics: ["like-big-brands", "delivery"], swaps: [{ topic: "delivery", option: "They pick it up", text: "Order your cake, then pick it up at the bakery" }, { topic: "delivery", option: "Delivery nearby only", text: "We deliver to homes near the bakery" }] },
        { kind: "catalogue", variant: "grid", size: "wide", title: "Pick a cake to start from", items: [item("Birthday cake", "Your message on top"), item("Wedding cake", "Two or three layers"), item("Photo cake", "With your own picture")], topics: [], asked: "custom-cakes" },
        { kind: "form", variant: "plain", size: "narrow", title: "Checkout", text: "Customers pay online at checkout", button: "Pay now", items: [item("Name on the card", "", { tag: "text" }), item("Card number", "", { tag: "text" }), item("I agree to pay now", "", { tag: "tick" })], topics: ["payment-method"], swaps: [{ topic: "payment-method", option: "No online payments", text: "Tell us about your cake. Your order opens in WhatsApp, and you pay at the bakery's usual way.", button: "Order on WhatsApp", items: [item("Which cake?", "", { tag: "text" }), item("When do you need it?", "", { tag: "text" })] }, { topic: "payment-method", option: "Pay a deposit online", text: "Pay a deposit now and the rest later", button: "Pay the deposit" }] },
      ],
    }],
  },
};

/** The example as a visitor first sees it: the request has been read, and an early version is ready to correct. */
export function exampleProject(stamp: Stamp): Project {
  const blank = blankProject(DEMO_ID, stamp.now);
  const asked: Project = { ...blank, title: "Bakery website", messages: [{ id: stamp.newId(), kind: "request", text: REQUEST, at: stamp.now }], agent: { ...blank.agent, mode: "manual" }, pending: "request" };
  const read = takeTurn(asked, "request", checkTurn(asked, FIRST).output, stamp);
  return applyPreview(read, checkPreview(read, WRONG).output, stamp);
}

/** Prepared answers for the few steps the example offers. Anything else gets none, and the page says so. */
export function exampleAnswer(route: string, project: Project): unknown {
  const last = clientMessages(project).at(-1)?.text;
  if (project.pending === "reply" && last === REPLY) return { ...checkTurn(project, SECOND), dropped: 0 };
  if (route === "preview") return { output: checkPreview(project, WRONG).output };
  if (route !== "brief") return null;
  const facts = confirmedRequirements(project);
  const things = facts.filter((f) => !["budget", "timeline", "goal", "audience"].includes(f.category));
  return {
    overview: `The client asked for: ${facts.map((f) => f.text.replace(/[.\s]+$/, "")).join("; ")}.`,
    deliverables: things.map((f) => ({ text: f.text, topics: [f.topic] })),
    acceptance: things.map((f) => ({ text: `Check: ${f.text.replace(/[.\s]+$/, "")}`, topics: [f.topic] })),
  } satisfies BriefOutput;
}
