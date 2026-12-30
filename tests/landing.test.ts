// The front page's samples: written by hand, but judged by the app's own rules.
import { describe, expect, it } from "vitest";
import { INVENTED, lab, LAB_REQUEST, labProject, notThat } from "@/lib/demo/landing";

describe("the laboratory", () => {
  const { points, refused } = lab();
  const of = (state: string) => points.filter((p) => p.state === state);
  it("sorts the request the way the app would", () => {
    if (process.env.SHOW) console.log(JSON.stringify({ points, problems: labProject().problems }, null, 1));
    expect(of("confirmed").map((p) => p.text)).toContain("A five-page website");
    expect(of("excluded").map((p) => p.text)).toEqual(["No online payments"]);
    expect(of("unclear").map((p) => p.quote).sort()).toEqual(["I need it soon", "affordable", "modern"]);
    expect(of("missing").map((p) => p.text)).toEqual(["Which five pages"]);
  });
  it("quotes only the client's own words, and asks about everything open", () => {
    for (const p of points) {
      if (p.quote) expect(LAB_REQUEST).toContain(p.quote);
      if (p.state === "unclear" || p.state === "missing") expect(p.question).not.toBe("");
    }
  });
  it("refuses the claim that nobody made", () => {
    expect(refused).toEqual(INVENTED);
    expect(JSON.stringify(points)).not.toContain(INVENTED.text);
  });
});

describe("Not that, on the front page", () => {
  const story = notThat();
  it("shows the checkout until the client's correction is approved", () => {
    expect(JSON.stringify(story.before.layout)).toContain("Pay now");
    const none = story.outcomes.find((o) => o.option === "No online payments")!;
    expect(none.waiting).toEqual(["No online payments"]);
    expect(none.settled).toEqual({ text: "No online payments", excluded: true });
    expect(JSON.stringify(none.after.layout)).toContain("Order on WhatsApp");
    expect(JSON.stringify(none.after.layout)).not.toContain("Pay now");
  });
  it("is the same on every build", () => expect(notThat()).toEqual(story));
});
