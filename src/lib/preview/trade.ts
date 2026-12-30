// What line of work a website is for, and which page composition suits it. Plain rules, so a sketch looks right even when Gemini said nothing about it.
import type { Style } from "./layout";

export const TRADES = ["cafe", "dining", "fashion", "software", "freight", "studio", "care", "sport", "stay", "travel", "garden", "event", "drive", "shop", "work"] as const;
export type Trade = (typeof TRADES)[number];

/** The ways a page can be put together. Each has its own header, opening, lists and ending. */
export type Pattern = "journal" | "table" | "maison" | "product" | "corporate" | "index" | "calm";

const WORDS: [Trade, RegExp][] = [
  ["cafe", /\b(?:coffee|caf[eé]s?|espresso|bakery|bakers?|cakes?|tea (?:shop|stall|house))\b/gi],
  ["dining", /\b(?:restaurants?|bistro|diner|food|dish(?:es)?|menu|chef|catering|pizz(?:a|eria)|meals?)\b/gi],
  ["fashion", /\b(?:fashion|cloth(?:es|ing)|garments?|apparel|boutique|tailor(?:ing)?|dress(?:es)?|sarees?|jewell?ery|textiles?)\b/gi],
  ["freight", /\b(?:logistics?|freight|cargo|shipping company|warehous(?:e|ing)|transport(?:ation)?|trucks?|trucking|couriers?|supply chain)\b/gi],
  ["software", /\b(?:software|saas|start-?ups?|tech(?:nology)?|platform|apps?|ai|cloud|automation|developers? tool)\b/gi],
  ["studio", /\b(?:portfolio|designers?|photographers?|illustrators?|artists?|architects?|film-?makers?|studio|creative|freelancers?)\b/gi],
  ["event", /\b(?:weddings?|events?|bride|ceremony|conference|festival)\b/gi],
  ["care", /\b(?:clinics?|doctors?|dent(?:al|ists?)|hospital|therap(?:y|ists?)|health|wellness|spa|salon|massage|yoga)\b/gi],
  ["sport", /\b(?:gyms?|fitness|courts?|badminton|tennis|sports?|training|football|cricket|martial arts)\b/gi],
  ["stay", /\b(?:hotels?|rooms?|villas?|apartments?|real estate|propert(?:y|ies)|homestay|interiors?|furniture)\b/gi],
  ["travel", /\b(?:travel|tours?|trips?|trek(?:king)?|holidays?|beach)\b/gi],
  ["garden", /\b(?:florists?|flowers?|plants?|gardens?|nursery|farms?)\b/gi],
  ["drive", /\b(?:cars?|vehicles?|taxi|bikes?|vans?|garage|driving)\b/gi],
  ["shop", /\b(?:shop|store|products?|gifts?|goods|sell)\b/gi],
];

/** The line of work these words speak of most. The first ones win a tie, because they are the more exact ones. */
export function tradeOf(...said: string[]): Trade {
  for (const words of said) {
    const [best] = WORDS.map(([trade, find]) => ({ trade, n: words.match(find)?.length ?? 0 })).sort((a, b) => b.n - a.n);
    if (best.n) return best.trade;
  }
  return "work";
}

const BY_STYLE: Record<Style, Pattern> = { editorial: "journal", minimal: "calm", corporate: "corporate", luxury: "maison", playful: "index", functional: "corporate" };
const OWN: Partial<Record<Trade, Partial<Record<Style, Pattern>>>> = {
  dining: { editorial: "table", functional: "table" },
  fashion: { minimal: "maison" },
  software: { functional: "product", minimal: "product", corporate: "product" },
  studio: { editorial: "index" },
};
export const patternOf = (trade: Trade, style: Style): Pattern => OWN[trade]?.[style] ?? BY_STYLE[style];

/** A neutral name for the header. Never a business name: that comes from the client. */
export const BRAND: Record<Trade, string> = {
  cafe: "Your café", dining: "Your restaurant", fashion: "Your label", software: "Your product", freight: "Your company", studio: "Your name", care: "Your practice", sport: "Your club",
  stay: "Your place", travel: "Your journeys", garden: "Your garden", event: "Your day", drive: "Your garage", shop: "Your shop", work: "Your business",
};
