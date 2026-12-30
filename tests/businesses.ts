// Five made-up businesses with the answer a model could give for each. Nothing here came from a real client or a real model call.
import type { PreviewOutput } from "@/lib/preview/contract";
import { blankProject, type Fact, type Project } from "@/lib/state/project";

const at = "2026-12-30T10:00:00.000Z";
type F = [topic: string, status: Fact["status"], text: string, quote?: string, nature?: Fact["nature"], category?: Fact["category"]];
const project = (id: string, title: string, text: string, facts: F[]): Project => ({
  ...blankProject(id, at), title, revision: 1, messages: [{ id: "m1", kind: "request", text, at }],
  facts: facts.map(([topic, status, said, quote, nature = "requirement", category = "feature"]) => ({ id: topic, topic, category, text: said, status, ...(quote ? { quote, messageId: "m1" } : {}), importance: "important", why: "", nature }) as unknown as Fact),
});
const flaw = (topic: string, label: string, part: string, quote: string, bad: string, ask: string, options: string[], theme = "bare") => ({ topic, label, part, quote, bad, why: "The client left this open.", ask, options, theme, screen: "" });
const item = (name: string, note = "", tag = "", choices: string[] = []) => ({ name, note, tag, price: "", choices });
const sec = (kind: string, variant: string, title: string, more: object = {}) => ({ kind, variant, size: "full", title, text: "", button: "", goto: "", search: false, choices: [], items: [], topics: [], asked: "", swaps: [], ...more });
const done = (title: string) => ({ name: "Done", sections: [sec("confirm", "ticket", title)] });

export interface Business { project: Project; raw: PreviewOutput }
const make = (p: Project, flaws: ReturnType<typeof flaw>[], layout: object): Business => ({ project: p, raw: { surface: "page", flaws, layout: { photo: "natural", looks: [], depends: [], ...layout } } as unknown as PreviewOutput });

export const BUSINESSES: Record<"coffee" | "fashion" | "startup" | "logistics" | "portfolio", Business> = {
  coffee: make(
    project("coffee", "Coffee shop website", "We run a small premium coffee shop. I want a warm website that shows our coffee and pastries, and people should be able to reserve a table. No online payment please.", [
      ["products", "confirmed", "Show the coffee and pastries", "shows our coffee and pastries"], ["reserve", "confirmed", "Visitors can reserve a table", "reserve a table"], ["payment", "confirmed", "No online payment", "No online payment please", "exclusion"],
      ["mood", "unclear", "A warm look", "warm website"], ["prices", "missing", "Whether prices are shown"], ["reply", "missing", "How a reservation is confirmed"]]),
    [flaw("mood", "Look", "look", "warm website", "Soft blush and dark green, serif letters", "What does warm mean to you?", ["Dark and cosy", "Bright and colourful"]), flaw("prices", "Prices", "prices", "", "The list shows no prices", "Should the list show prices?", ["Show every price", "Show prices for coffee only"]), flaw("reply", "Reservations", "contact", "", "Guests wait for your call to be sure", "How should guests know they have a table?", ["At once on the page", "By a text message"])],
    { trade: "cafe", heading: "Your café", style: "editorial", picture: "food", tone: "warm", accent: "green", type: "serif", corners: "sharp", space: "airy", nav: "top",
      looks: [{ topic: "mood", option: "Dark and cosy", tone: "forest", accent: "gold" }, { topic: "mood", option: "Bright and colourful", tone: "vivid", accent: "plain" }],
      screens: [
        { name: "Home", sections: [sec("hero", "split", "Coffee worth sitting down for", { text: "Come in, take a table and stay for a pastry.", button: "Reserve a table", goto: "Reserve", topics: ["mood"] }), sec("catalogue", "feature", "On the counter today", { items: [item("Flat white", "Espresso with silky milk", "Coffee"), item("Butter croissant", "Best while warm", "Pastries"), item("Filter coffee", "Brewed by the cup", "Coffee"), item("Cinnamon bun", "To share, or not", "Pastries")], goto: "Reserve", topics: ["prices"], asked: "products" }), sec("text", "questions", "Before you come", { items: [item("Can I bring a laptop?", "Your answer."), item("Is there space for a group?", "Your answer.")] })] },
        { name: "Reserve", sections: [sec("schedule", "slots", "Choose a day and a time", { size: "wide", choices: ["8:00", "10:00", "13:00", "16:00"], asked: "reserve" }), sec("form", "plain", "Your table", { size: "narrow", button: "Ask for this table", goto: "Done", items: [item("Your name", "", "text"), item("Phone number", "", "text"), item("Guests", "", "number")], topics: ["reply"] })] },
        done("We have your request")] }),
  fashion: make(
    project("fashion", "Luxury clothing brand website", "Our clothing label is launching a new collection. The website must feel exclusive, with big pictures. Visitors book a private fitting. We do not sell online.", [
      ["pictures", "confirmed", "Large pictures of the collection", "with big pictures"], ["fitting", "confirmed", "Visitors book a private fitting", "book a private fitting"], ["shop", "confirmed", "No online shop", "We do not sell online", "exclusion"],
      ["feel", "unclear", "It feels exclusive", "feel exclusive"], ["prices", "missing", "Whether prices are named"], ["words", "missing", "How much is written about each piece"]]),
    [flaw("feel", "Look", "look", "feel exclusive", "Pale stone, thin letters, a lot of empty space", "What should exclusive look like?", ["Black and dramatic", "Warm and personal"]), flaw("prices", "Prices", "prices", "", "Prices only when somebody asks", "Should visitors see prices?", ["Show all prices", "Show a starting price"]), flaw("words", "Words", "copy", "", "Only the name of each piece", "How much should we say about each piece?", ["A short story each", "Fabric and care"])],
    { trade: "fashion", heading: "Your label", style: "luxury", picture: "goods", tone: "stone", accent: "plain", type: "serif", corners: "sharp", space: "airy", nav: "top",
      looks: [{ topic: "feel", option: "Black and dramatic", tone: "dark", accent: "gold" }, { topic: "feel", option: "Warm and personal", tone: "warm", accent: "red", style: "editorial" }],
      screens: [
        { name: "Collection", sections: [sec("hero", "cover", "The new collection", { button: "Book a private fitting", goto: "Fitting", topics: ["feel"] }), sec("catalogue", "feature", "", { items: [item("The travel bag"), item("The heavy knit"), item("The linen dress"), item("The tailored coat")], goto: "Fitting", topics: ["prices", "words"], asked: "pictures" })] },
        { name: "Fitting", sections: [sec("schedule", "month", "Choose your day", { size: "wide", asked: "fitting" }), sec("form", "plain", "Who may we expect?", { size: "narrow", button: "Request the fitting", goto: "Done", items: [item("Your name", "", "text"), item("Phone or email", "", "text")] })] },
        done("Your request is with us")] }),
  startup: make(
    project("startup", "Technology startup website", "We are a tech startup with software that helps small teams plan their week. Need a modern website that explains it and lets people ask for a demo. Keep it simple.", [
      ["explain", "confirmed", "Explain how the software helps teams plan their week", "helps small teams plan their week"], ["demo", "confirmed", "Visitors can ask for a demo", "ask for a demo"],
      ["modern", "unclear", "A modern look", "modern website"], ["price", "missing", "Whether plans and prices are shown"], ["people", "unclear", "Which teams it is for", "small teams"]]),
    [flaw("modern", "Look", "look", "modern website", "White page, one strong blue, rounded buttons", "What does modern mean to you?", ["Dark and technical", "Friendly and colourful"], "corporate"), flaw("price", "Price", "prices", "", "The price comes after the demo", "Should visitors see the price?", ["Show the plans", "Show a starting price"]), flaw("people", "Who it speaks to", "copy", "small teams", "It speaks to the owner of the company", "Who should it speak to?", ["The team leader", "Everyone in the team"])],
    { trade: "software", heading: "Your product", style: "functional", picture: "none", tone: "light", accent: "blue", type: "sans", corners: "round", space: "normal", nav: "top",
      looks: [{ topic: "modern", option: "Dark and technical", tone: "ink", accent: "teal", type: "mono" }, { topic: "modern", option: "Friendly and colourful", tone: "vivid", accent: "violet", style: "playful" }],
      screens: [
        { name: "Overview", sections: [sec("hero", "split", "Plan the week in one place", { text: "Everyone sees what is next, without another meeting.", button: "Ask for a demo", goto: "Demo", topics: ["modern", "people"] }), sec("catalogue", "feature", "From Monday to Friday", { items: [item("Write down the week", "One list for the whole team"), item("Give each task a person", "Nobody has to ask who does it"), item("Move what slips", "Drag it to another day"), item("Look back on Friday", "See what got done")], goto: "Demo", asked: "explain", topics: ["price"] }), sec("text", "plain", "Who it is for", { items: [item("Small teams"), item("People who plan together"), item("Work that changes during the week")] })] },
        { name: "Demo", sections: [sec("form", "plain", "Ask for a demo", { size: "wide", button: "Send", goto: "Done", asked: "demo", items: [item("Your name", "", "text"), item("Work email", "", "text"), item("Team size", "", "choice", ["2 to 5", "6 to 20", "More"])] }), sec("tracker", "list", "What happens next", { size: "narrow", items: [item("You send this"), item("We suggest a time"), item("You see it work")] })] },
        done("Your request was sent")] }),
  logistics: make(
    project("logistics", "Logistics company website", "Our logistics company needs a professional website. Customers should see our services by road and sea and request a quote. We already track parcels in another system, so no tracking.", [
      ["services", "confirmed", "Show transport by road and by sea", "services by road and sea"], ["quote", "confirmed", "Customers can request a quote", "request a quote"], ["tracking", "confirmed", "No parcel tracking", "no tracking", "exclusion"],
      ["pro", "unclear", "It looks professional", "professional website"], ["answer", "missing", "How fast a quote is answered"], ["area", "missing", "Which area is served"]]),
    [flaw("pro", "Look", "look", "professional website", "Navy blue with orange, strong bold letters", "What makes a site professional to you?", ["Light and simple", "Dark and modern"], "corporate"), flaw("answer", "Quotes", "contact", "", "A quote takes a few working days", "How should people get their quote?", ["The same day by phone", "By email the next day"]), flaw("area", "Area", "hours", "", "It never says where you deliver", "Which area should we name?", ["This city only", "The whole country"])],
    { trade: "freight", heading: "Your company", style: "corporate", picture: "vehicle", tone: "light", accent: "orange", type: "sans", corners: "sharp", space: "normal", nav: "top",
      looks: [{ topic: "pro", option: "Light and simple", tone: "light", accent: "blue", style: "minimal" }, { topic: "pro", option: "Dark and modern", tone: "ink", accent: "orange" }],
      screens: [
        { name: "Home", sections: [sec("hero", "split", "Your goods, by road and by sea", { text: "Tell us what has to go where. You get one quote for the whole way.", button: "Request a quote", goto: "Quote", topics: ["pro"] }), sec("catalogue", "grid", "Services", { items: [item("Sea freight", "Full and shared containers"), item("Road freight", "Direct and shared loads"), item("Storage", "Between arrival and delivery")], goto: "Quote", asked: "services", topics: ["area"] }), sec("tracker", "line", "From request to delivery", { items: [item("You ask"), item("We quote"), item("We collect"), item("It arrives")] })] },
        { name: "Quote", sections: [sec("form", "plain", "Request a quote", { size: "wide", button: "Send the request", goto: "Done", asked: "quote", topics: ["answer"], items: [item("Collect from", "", "text"), item("Deliver to", "", "text"), item("What is it?", "", "choice", ["Pallets", "Container", "Something else"]), item("Phone or email", "", "text")] }), sec("summary", "panel", "Your request", { size: "narrow" })] },
        done("Your request was sent")] }),
  portfolio: make(
    project("portfolio", "Portfolio for a freelance designer", "I'm a freelance graphic designer and need a portfolio that shows my projects. It should be bold and people should contact me easily.", [
      ["projects", "confirmed", "Show the projects", "shows my projects"], ["contact", "confirmed", "People can make contact easily", "contact me easily"],
      ["bold", "unclear", "A bold look", "It should be bold"], ["about", "missing", "Whether there is a page about the designer"], ["detail", "missing", "How much each project explains"]]),
    [flaw("bold", "Look", "look", "It should be bold", "Bright yellow with giant black letters", "What does bold mean to you?", ["Black and white only", "Many colours"], "loud"), flaw("detail", "Projects", "list", "", "Pictures only, no explanation", "What should people learn about a project?", ["The story behind it", "Client and task"]), flaw("about", "About you", "navigation", "", "Nothing about you as a person", "Should people read about you?", ["A page about me", "A few lines at the end"])],
    { trade: "studio", heading: "Your name", style: "playful", picture: "goods", tone: "vivid", accent: "plain", type: "sans", corners: "sharp", space: "airy", nav: "top",
      looks: [{ topic: "bold", option: "Black and white only", tone: "dark", accent: "plain", photo: "gray" }, { topic: "bold", option: "Many colours", tone: "light", accent: "pink" }],
      screens: [
        { name: "Work", sections: [sec("hero", "cover", "I make things look back", { text: "Graphic design for print and screen.", button: "Write to me", goto: "Contact", topics: ["bold", "about"] }), sec("catalogue", "feature", "Projects", { items: [item("Example project 1", "Poster series", "Print"), item("Example project 2", "Identity", "Brand"), item("Example project 3", "Exhibition", "Print"), item("Example project 4", "Packaging", "Brand")], goto: "Project", topics: ["detail"], asked: "projects" })] },
        { name: "Project", sections: [sec("detail", "plain", "", { button: "Ask about a project like this", goto: "Contact" })] },
        { name: "Contact", sections: [sec("form", "plain", "What are you working on?", { button: "Send", goto: "Done", asked: "contact", items: [item("Your name", "", "text"), item("Email", "", "text"), item("The project in a few words", "", "long")] })] },
        done("Your message was sent")] }),
};
