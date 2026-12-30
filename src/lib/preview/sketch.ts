// The version shown when Gemini sent its guesses without a usable layout: our own page, put together from what this client confirmed.
// It goes through the same checks as a composed one, so it cannot show anything the client ruled out.
import type { Flaw, Project } from "@/lib/state/project";
import { clashes } from "@/lib/validation/money";
import { checkLayout, clipped } from "./compose";
import { relink, ROOM, type Layout } from "./layout";
import { BRAND, tradeOf, type Trade } from "./trade";

type Design = Pick<Layout, "tone" | "accent" | "type" | "corners" | "space"> & { style: NonNullable<Layout["style"]> };
const DESIGNS: Record<Trade, Design> = {
  cafe: { style: "editorial", tone: "warm", accent: "green", type: "serif", corners: "sharp", space: "airy" },
  dining: { style: "editorial", tone: "dark", accent: "orange", type: "narrow", corners: "sharp", space: "airy" },
  fashion: { style: "luxury", tone: "stone", accent: "plain", type: "serif", corners: "sharp", space: "airy" },
  software: { style: "functional", tone: "light", accent: "blue", type: "sans", corners: "round", space: "normal" },
  freight: { style: "corporate", tone: "light", accent: "orange", type: "sans", corners: "sharp", space: "normal" },
  studio: { style: "playful", tone: "vivid", accent: "plain", type: "wide", corners: "sharp", space: "airy" },
  care: { style: "minimal", tone: "soft", accent: "teal", type: "sans", corners: "round", space: "airy" },
  sport: { style: "playful", tone: "light", accent: "orange", type: "narrow", corners: "soft", space: "normal" },
  stay: { style: "luxury", tone: "forest", accent: "gold", type: "serif", corners: "sharp", space: "airy" },
  travel: { style: "editorial", tone: "light", accent: "teal", type: "serif", corners: "soft", space: "airy" },
  garden: { style: "minimal", tone: "stone", accent: "green", type: "serif", corners: "round", space: "airy" },
  event: { style: "editorial", tone: "stone", accent: "plain", type: "serif", corners: "sharp", space: "airy" },
  drive: { style: "corporate", tone: "ink", accent: "orange", type: "narrow", corners: "sharp", space: "normal" },
  shop: { style: "editorial", tone: "stone", accent: "red", type: "serif", corners: "soft", space: "normal" },
  work: { style: "corporate", tone: "light", accent: "blue", type: "sans", corners: "soft", space: "normal" },
};
/** The look a guess describes, for the colours the preview starts with. */
const THEMED: Partial<Record<Flaw["theme"], Partial<Design>>> = {
  loud: { style: "playful", tone: "vivid", accent: "pink", type: "sans" },
  dark: { style: "luxury", tone: "dark", accent: "gold", type: "serif" },
  sugary: { style: "playful", tone: "soft", accent: "pink", corners: "round" },
  corporate: { style: "corporate", tone: "ink", accent: "blue", type: "sans" },
};
/** Only words that clearly name a look. An answer that names none is noted, and nothing pretends to change. */
const LOOKS: [RegExp, Partial<Design>][] = [
  [/\b(?:dark|black)\b/i, { tone: "dark", accent: "gold" }],
  [/\b(?:bright|bold|colou?rful|vivid|fun)\b/i, { tone: "vivid", accent: "plain", style: "playful" }],
  [/\b(?:warm|cosy|cozy|earthy|homely)\b/i, { tone: "warm", accent: "red", style: "editorial" }],
  [/\b(?:calm|soft|pastel|green|natural)\b/i, { tone: "soft", accent: "teal" }],
  [/\b(?:clean|simple|minimal|white|light|plain)\b/i, { tone: "light", accent: "plain", style: "minimal" }],
];

/** Colours that a guess or an option names in so many words. What the client reads must be what the client sees. */
const TONE_WORDS: [Layout["tone"], RegExp][] = [
  ["ink", /\bnavy\b/i], ["vivid", /\byellow\b/i], ["warm", /\b(?:blush|beige|cream|sand|peach)\b/i], ["stone", /\b(?:stone|gr[ae]y)\b/i],
  ["dark", /\bblack\b(?! (?:letters|text|type|and white))/i], ["light", /\bwhite\b(?! (?:letters|text|type))/i],
];
const ACCENT_WORDS: [Layout["accent"], RegExp][] = [["orange", /\borange\b/i], ["gold", /\bgold(?:en)?\b/i], ["teal", /\b(?:teal|turquoise)\b/i], ["green", /\bgreen\b/i], ["pink", /\bpink\b/i], ["violet", /\b(?:violet|purple)\b/i], ["red", /\bred\b/i], ["blue", /(?<!navy )\bblue\b/i]];
function named(words: string): Partial<Design> {
  const tone = TONE_WORDS.find(([, x]) => x.test(words))?.[0];
  const accent = ACCENT_WORDS.find(([, x]) => x.test(words))?.[0];
  return { ...(tone && { tone }), ...(accent && { accent }) };
}

/** Example things, the title above them and the opening line. General on purpose: they state nothing about this business. */
const EXAMPLES: Record<Trade, { hero: string; title: string; items: [string, string][] }> = {
  cafe: { hero: "Come in for coffee", title: "From the counter", items: [["Coffee", "Short, long or with milk"], ["Pastries", "To have with it"], ["Filter coffee", "For taking your time"], ["Something sweet", "For the afternoon"]] },
  dining: { hero: "A table is waiting", title: "From the menu", items: [["Small plates", "To start or to share"], ["Main dishes", "For lunch and dinner"], ["Bread", "On the side"], ["Desserts", "Something sweet"]] },
  fashion: { hero: "The new collection", title: "The pieces", items: [["Bags", "For every day"], ["Knitwear", "For cooler days"], ["Linen", "For warm days"], ["Made to measure", "For one person"]] },
  software: { hero: "One place for the work", title: "How it works", items: [["Start", "Add what you are working on"], ["Together", "See who does what"], ["Finish", "Know when it is done"]] },
  freight: { hero: "Moving your goods", title: "Ways to send", items: [["By road", "From door to door"], ["By sea", "For full containers"], ["Storage", "Until it is needed"]] },
  studio: { hero: "Selected work", title: "Projects", items: [["Example project 1", "Colour and pattern"], ["Example project 2", "Shape and light"], ["Example project 3", "Black and white"], ["Example project 4", "Paper"]] },
  care: { hero: "Take care of yourself", title: "What you can come for", items: [["First visit", "To talk it through"], ["Treatment", "In a quiet room"], ["Follow-up", "To see how it goes"]] },
  sport: { hero: "Time to play", title: "Choose what to do", items: [["Strength", "On your own"], ["Group class", "Together"], ["Climbing", "Indoors"], ["Open floor", "In the hall"]] },
  stay: { hero: "Stay a little longer", title: "The rooms", items: [["Double room", "For two"], ["Family room", "For four"], ["Suite", "With more space"]] },
  travel: { hero: "Where to next?", title: "Places to go", items: [["By the coast", "Slow days"], ["In the mountains", "Long walks"], ["In the snow", "For winter"], ["On the road", "At your own pace"]] },
  garden: { hero: "Something for the table", title: "In season", items: [["Tulips", "One kind, many stems"], ["Mixed bouquet", "In warm colours"], ["Roses", "In a basket"], ["For somebody", "Wrapped as a gift"]] },
  event: { hero: "The day itself", title: "Parts of the day", items: [["Flowers", "For the tables"], ["Evening", "Drinks and dinner"], ["Details", "Paper and cloth"]] },
  drive: { hero: "Ready to drive", title: "Choose a car", items: [["Small car", "For the city"], ["Family car", "Room for five"], ["Large car", "Room for luggage"]] },
  shop: { hero: "Have a look around", title: "In the shop", items: [["For the bike", "Leather"], ["For the living room", "Furniture"], ["For the table", "Glass"], ["For the kitchen", "Copper"]] },
  work: { hero: "How can we help?", title: "What we do", items: [["A first talk", "To hear what you need"], ["The work", "Step by step"], ["Afterwards", "When you have questions"]] },
};
const TIMES = ["9:00", "11:00", "14:00", "16:00", "18:00"];
const field = (name: string, tag = "text", choices: string[] = []) => ({ name, note: "", tag, price: "", choices });

type Guess = Pick<Flaw, "id" | "topic" | "bad" | "options" | "part" | "theme" | "screen">;

function page(p: Project, flaws: Guess[], trade: Trade) {
  const asked = p.facts.filter((f) => f.status === "confirmed" && f.nature === "requirement" && !["budget", "timeline", "goal", "audience", "design", "style", "brand"].includes(f.category));
  const wants = p.facts.filter((f) => f.nature === "requirement").map((f) => `${f.text} ${f.quote ?? ""}`).join(" ");
  const can = (word: RegExp, thing: string) => word.test(wants) && !clashes(p, thing);
  const books = can(/\b(?:book|booking|bookings|reserve|reservations?|appointments?|slots?)\b/i, "online booking");
  const orders = !books && can(/\b(?:orders?|ordering|buy|sell|shop|checkout)\b/i, "online ordering");
  const quotes = !books && !orders && can(/\b(?:quotes?|quotations?|estimates?)\b/i, "online quote");
  const demo = !books && !orders && !quotes && can(/\bdemos?\b/i, "online demo");
  const task = books ? "Book" : orders ? "Order" : quotes ? "Quote" : demo ? "Demo" : "Contact";
  const at = (...parts: Flaw["part"][]) => flaws.filter((f) => parts.includes(f.part)).map((f) => f.topic);
  const action = flaws.find((f) => f.part === "action");
  const points = asked.flatMap((f) => { const whole = [f.text, f.quote ?? ""].find((x) => x && x.length <= ROOM.name); return whole ? [whole[0].toUpperCase() + whole.slice(1)] : []; }).slice(0, 6).map((name) => ({ name, note: "", tag: "", price: "", choices: [] }));
  const { hero, title, items } = EXAMPLES[trade];
  const things = items.map(([name, note]) => ({ name, note, tag: "", price: "", choices: [] }));
  const form = books
    ? { title: "Your details", button: "Send the booking", items: [field("Your name"), field("Phone number"), field("How many people", "number")] }
    : orders
      ? { title: "Your order", button: "Send the order", items: [field("Your name"), field("Phone number"), field("What would you like?", "long")] }
      : quotes
        ? { title: "Request a quote", button: "Send the request", items: [field("What do you need?"), field("When?"), field("Phone or email")] }
      : demo
        ? { title: "Ask for a demo", button: "Send the request", items: [field("Your name"), field("Work email"), field("What should we show you?", "long")] }
      : { title: "Send a message", button: "Send", items: [field("Your name"), field("Phone or email"), field("Your message", "long")] };
  return [
    {
      name: "Home",
      sections: [
        { kind: "hero", variant: "split", title: hero, button: books ? "Pick a time" : orders ? "Start an order" : quotes ? "Request a quote" : demo ? "Ask for a demo" : "Get in touch", goto: task, topics: at("look", "fonts", "logo", "navigation", "copy", "action"), swaps: action ? action.options.map((option) => ({ topic: action.topic, option, button: option })) : [] },
        { kind: "catalogue", variant: "grid", title, items: things, goto: task, topics: at("list", "prices", "photos") },
        ...(points.length > 1 ? [{ kind: "text", variant: "plain", title: "What you can do here", items: points }] : []),
      ],
    },
    {
      name: task,
      sections: [
        ...(books ? [{ kind: "schedule", variant: "slots", size: "wide", title: "Pick a day and a time", choices: TIMES, topics: at("hours") }] : []),
        { kind: "form", variant: "plain", size: books ? "narrow" : "full", ...form, goto: "Done", topics: [...at("payment", "contact"), ...(books ? [] : at("hours"))] },
      ],
    },
    { name: "Done", sections: [{ kind: "confirm", variant: "ticket", title: books ? "Your booking was sent" : orders ? "Your order was sent" : quotes || demo ? "Your request was sent" : "Your message was sent" }] },
  ];
}

/** Software: one screen for each place its guesses name. */
function app(flaws: Guess[]) {
  const names = [...new Set(flaws.map((f) => f.screen?.trim() || "Overview"))].slice(0, 4);
  const rows = ["New", "In progress", "Done", "New"].map((tag, n) => ({ name: `Example ${n + 1}`, note: "", tag, price: "", choices: [] }));
  return names.map((name, i) => {
    const here = flaws.filter((f) => (f.screen?.trim() || "Overview") === name || (i === names.length - 1 && !names.includes(f.screen?.trim() || "Overview")));
    const entry = here.filter((f) => f.part === "form" || f.part === "access" || f.part === "payment");
    const rest = here.filter((f) => !entry.includes(f));
    const more = names[(i + 1) % names.length];
    return {
      name,
      sections: [
        ...(rest.length || !entry.length ? [{ kind: "dashboard", variant: i % 2 ? "columns" : "table", size: entry.length ? "wide" : "full", title: name, choices: ["New", "In progress", "Done"], items: rows, topics: rest.map((f) => f.topic) }] : []),
        ...(entry.length ? [{ kind: "form", variant: "plain", size: rest.length ? "narrow" : "full", title: rest.length ? "Add a new one" : name, button: "Save", goto: more, items: [field("Name"), field("Date"), field("Notes", "long")], topics: entry.map((f) => f.topic) }] : []),
        ...(names.length === 1 ? [{ kind: "tracker", variant: "line", title: "What happens next", items: ["New", "In progress", "Done"].map((x) => ({ name: x, note: "", tag: "", price: "", choices: [] })) }] : []),
      ],
    };
  });
}

/** The line of work, from what the project is called first and from what the client wrote after that. */
export const tradeIn = (p: Project): Trade => tradeOf(`${p.kind} ${p.title}`, [...p.facts.map((f) => f.text), ...p.messages.map((m) => m.text)].join(" "));

/** Nothing for work that is not on a screen: that is shown as cards. */
export function sketch(p: Project): Layout | undefined {
  const preview = p.preview;
  if (!preview || preview.surface === "cards" || !preview.flaws.length) return undefined;
  const { flaws, surface } = preview;
  const trade = tradeIn(p);
  const look = flaws.find((f) => f.part === "look");
  const design: Design = surface === "app" ? { style: "functional", tone: "light", accent: "teal", type: "sans", corners: "soft", space: "tight" } : DESIGNS[trade];
  const layout = checkLayout(p, {
    ...design, ...(look && THEMED[look.theme]), ...(look && named(look.bad)), trade, picture: "none", photo: "natural", heading: surface === "app" ? clipped(p.title, ROOM.heading) : BRAND[trade], nav: surface === "app" ? "side" : "top",
    looks: look ? look.options.flatMap((option) => { const found = { ...LOOKS.find(([words]) => words.test(option))?.[1], ...named(option) }; return Object.keys(found).length ? [{ topic: look.topic, option, ...found }] : []; }) : [],
    depends: [],
    screens: surface === "app" ? app(flaws) : page(p, flaws, trade),
  }, flaws);
  return layout && relink(layout, (topic) => flaws.find((f) => f.topic === topic)?.id);
}
