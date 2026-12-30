// Example photos for the sketches. All are CC0, public domain or under the Unsplash licence: see public/preview/credits.json.
import type { Trade } from "@/lib/preview/trade";

interface Set { hero: string; heroes?: [RegExp, string][]; band: string; end: string; items: string[]; words?: [RegExp, string][] }
const run = (name: string, ...n: number[]) => n.map((x) => `${name}-${x}`);

export const SETS: Partial<Record<Trade, Set>> = {
  cafe: { hero: "cafe-2", heroes: [[/cake|bak|bread|pastr/i, "cafe-7"]], band: "cafe-8", end: "cafe-9", items: run("cafe", 1, 6, 4, 7, 5, 3, 9), words: [[/croissant|pastr/i, "cafe-6"], [/bun|roll|cake|sweet|bak/i, "cafe-7"], [/filter|brew|drip|pour/i, "cafe-4"], [/bean|roast/i, "cafe-5"], [/cappuccino|breakfast/i, "cafe-3"], [/latte|white|espresso|coffee/i, "cafe-1"], [/bread|loaf/i, "dining-4"], [/seat|table|room/i, "cafe-8"]] },
  dining: { hero: "dining-1", band: "dining-8", end: "dining-9", items: run("dining", 2, 3, 4, 6, 5, 7), words: [[/bread|loaf/i, "dining-4"], [/dessert|sweet|breakfast|cake/i, "dining-6"], [/drink|wine|bar\b/i, "dining-7"], [/pasta|main/i, "dining-3"], [/cheese/i, "dining-5"], [/small|starter|salad|vegetable|side/i, "dining-2"], [/table|room|seat|private/i, "dining-8"]] },
  fashion: { hero: "fashion-1", band: "fashion-3", end: "fashion-7", items: run("fashion", 2, 4, 5, 6, 1, 3), words: [[/bag|leather|accessor|shoe/i, "fashion-2"], [/knit|wool/i, "fashion-4"], [/linen|silk|dress|fabric|cotton/i, "fashion-5"], [/made|tailor|coat|jacket|shirt|measure|alter|repair/i, "fashion-6"]] },
  freight: { hero: "freight-1", band: "freight-6", end: "freight-2", items: run("freight", 2, 5, 3, 4, 6), words: [[/road|truck|land|deliver|last/i, "freight-2"], [/sea|ocean|port|ship/i, "freight-5"], [/stor|warehouse|container/i, "freight-3"], [/harbou?r|custom|terminal/i, "freight-4"]] },
  studio: { hero: "studio-1", band: "studio-6", end: "studio-7", items: run("studio", 2, 3, 4, 5, 7) },
  care: { hero: "care-1", heroes: [[/dent|tooth|teeth/i, "care-2"]], band: "care-4", end: "care-5", items: run("care", 3, 4, 5, 1, 2), words: [[/dent|tooth|teeth/i, "care-2"], [/treat|exam|check|massage/i, "care-3"]] },
  sport: { hero: "sport-1", band: "sport-4", end: "sport-5", items: run("sport", 2, 3, 4, 5, 1), words: [[/climb|wall/i, "sport-4"], [/weight|strength|gym/i, "sport-2"], [/court|hall/i, "sport-1"]] },
  stay: { hero: "stay-2", band: "stay-5", end: "stay-6", items: run("stay", 1, 4, 3, 6, 5), words: [[/bed|double|single/i, "stay-1"], [/suite|family|living/i, "stay-4"]] },
  travel: { hero: "travel-2", band: "travel-3", end: "travel-1", items: run("travel", 4, 5, 6, 3, 1, 2), words: [[/beach|sea|coast/i, "travel-3"], [/snow|ski|winter/i, "travel-6"], [/cycl|bike|road/i, "travel-1"]] },
  garden: { hero: "garden-1", band: "garden-6", end: "garden-3", items: run("garden", 2, 4, 5, 3, 6, 1) },
  event: { hero: "dining-8", band: "garden-1", end: "fashion-5", items: ["garden-4", "dining-7", "fashion-5", "garden-5", "dining-9", "garden-3"] },
  drive: { hero: "freight-2", band: "travel-1", end: "travel-1", items: [] },
  shop: { hero: "shop-1", band: "shop-2", end: "shop-4", items: run("shop", 3, 2, 4, 1, 5) },
  work: { hero: "work-4", band: "work-2", end: "work-3", items: run("work", 1, 3, 2, 4) },
};
export type Place = "hero" | "band" | "end" | "item";

/** One photo for each thing in a list. A name that speaks of a photo gets that one, also when the client's answer changes the list, and none comes twice while others are left. */
export function photosFor(trade: Trade, names: string[]): (string | null)[] {
  const { items = [], words = [] } = SETS[trade] ?? {};
  const used = new Set<string>();
  const named = names.map((name) => { const file = words.find(([word, x]) => word.test(name) && !used.has(x))?.[1]; if (file) used.add(file); return file; });
  return named.map((file, n) => {
    const next = file ?? items.find((x) => !used.has(x)) ?? items[n % items.length] ?? null;
    if (next) used.add(next);
    return next;
  });
}
export const photoAt = (trade: Trade, place: Exclude<Place, "item">, about = ""): string | null => (place === "hero" && SETS[trade]?.heroes?.find(([word]) => word.test(about))?.[1]) || (SETS[trade]?.[place] ?? null);
