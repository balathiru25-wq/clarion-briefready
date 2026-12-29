// What Gemini could return for five unlike projects. Written by hand, for tests only. The app never shows these by itself.
import type { PreviewOutput } from "@/lib/preview/contract";
import { blankProject, type Fact, type Project } from "@/lib/state/project";

type Item = { name: string; note?: string; tag?: string; price?: string; choices?: string[] };
type Part = { kind: string; variant: string; size?: string; title?: string; text?: string; button?: string; goto?: string; search?: boolean; choices?: string[]; items?: Item[]; topics?: string[]; asked?: string; swaps?: { topic: string; option: string; hide?: boolean; text?: string; choices?: string[]; items?: Item[] }[] };
const items = (...all: (string | Item)[]): Item[] => all.map((i) => (typeof i === "string" ? { name: i } : i));
const fact = (topic: string, status: Fact["status"], text: string, quote?: string, nature: Fact["nature"] = "requirement"): Fact => ({ id: topic, topic, category: "feature", text, status, ...(quote ? { quote, messageId: "m1" } : {}), importance: "important", why: "", nature, addedAfterOriginal: false });
const flaw = (topic: string, label: string, bad: string, ask: string, options: string[], part: PreviewOutput["flaws"][number]["part"] = "action", quote = "", theme: PreviewOutput["flaws"][number]["theme"] = "bare") => ({ topic, label, part, quote, bad, why: "The client did not say.", ask, options, theme, screen: "Main" });
const project = (id: string, title: string, text: string, facts: Fact[]): Project => ({ ...blankProject(id, "2026-12-29T09:00:00.000Z"), title, revision: 1, messages: [{ id: "m1", kind: "request", text, at: "2026-12-29T09:00:00.000Z" }], facts });
const layout = (look: string, more: Record<string, unknown>, screens: Record<string, Part[]>) => {
  const [tone, accent, type, corners, space, nav] = look.split(" ");
  return { tone, accent, type, corners, space, nav, ...more, screens: Object.entries(screens).map(([name, sections]) => ({ name, sections })) };
};

export interface Sample { project: Project; raw: PreviewOutput }
export const SAMPLES: Record<"badminton" | "cars" | "photos" | "hospital" | "bees", Sample> = {
  badminton: {
    project: project("badminton", "Badminton court booking", "I run a badminton academy. People should book a court online. We have three courts. Fees are collected offline.", [
      fact("booking", "confirmed", "People should book a court online", "book a court online"), fact("fees", "confirmed", "Fees are collected offline", "Fees are collected offline", "exclusion"),
      fact("cancel", "missing", "Cancelling a booking"), fact("length", "missing", "Length of a booking"),
    ]),
    raw: {
      surface: "app",
      flaws: [flaw("cancel", "Cancelling", "A booking cannot be cancelled", "What if someone cannot come?", ["Cancel until the day before", "Call the academy"]), flaw("length", "Booking length", "Every booking is two hours", "How long is one booking?", ["One hour", "People choose"], "list")],
      layout: layout("vivid plain narrow soft tight tabs", { style: "playful", picture: "court", heading: "Court booking" }, {
        Courts: [{ kind: "schedule", variant: "board", title: "Pick a free court", choices: ["06:00", "08:00", "17:00", "19:00"], items: items("Court 1", "Court 2", "Court 3"), button: "Take this court", goto: "Players", topics: ["length"], asked: "booking", swaps: [{ topic: "length", option: "One hour", choices: ["06:00", "07:00", "08:00", "17:00", "18:00", "19:00"] }] }],
        Players: [{ kind: "form", variant: "plain", size: "wide", title: "Who is playing?", items: items({ name: "Players", tag: "number" }, { name: "Level", tag: "choice", choices: ["Beginner", "Regular", "Match"] }, { name: "Rackets needed", tag: "tick" }, { name: "Pay fees by card", tag: "text" }), button: "Check booking", goto: "Booked" }, { kind: "summary", variant: "panel", size: "narrow", title: "Your booking" }],
        Booked: [{ kind: "confirm", variant: "ticket", title: "Court booked", text: "Show this at the desk.", topics: ["cancel"], swaps: [{ topic: "cancel", option: "Cancel until the day before", text: "You can cancel until the day before." }, { topic: "cancel", option: "Call the academy", text: "Call the academy if you cannot come." }] }],
      }),
    },
  },
  cars: {
    project: project("cars", "Luxury car rental", "We rent luxury cars for weddings and weekends. I want a classy website where people choose a car and send a request.", [
      fact("choose", "confirmed", "People choose a car", "people choose a car"), fact("style", "unclear", "classy", "classy"), fact("driver", "missing", "With or without a driver"), fact("deposit", "missing", "Deposit"), fact("licence", "missing", "Checking the driving licence"),
    ]),
    raw: {
      surface: "page",
      flaws: [flaw("style", "Look", "Black and gold, no light", "Which look feels right?", ["Bright and calm", "Dark but simple"], "look", "classy", "dark"), flaw("driver", "Driver", "Every car comes without a driver", "Do your cars come with a driver?", ["Always with a driver", "People choose"], "list"), flaw("licence", "Driving licence", "The licence is checked at pick-up", "When do you check the driving licence?", ["Before the day", "We do not check it"], "card")],
      layout: layout("dark gold serif sharp airy top", { style: "luxury", picture: "vehicle", heading: "Car hire", looks: [{ topic: "style", option: "Bright and calm", tone: "light", accent: "plain", style: "minimal" }, { topic: "style", option: "Dark but simple", accent: "plain", style: "minimal" }], depends: [{ topic: "licence", on: "driver" }] }, {
        Cars: [{ kind: "hero", variant: "cover", title: "Arrive in something special", text: "Choose a car for the day or the weekend.", button: "See the cars", topics: ["style"] }, { kind: "catalogue", variant: "feature", title: "The cars", goto: "This car", search: true, items: items({ name: "Open-top car", note: "Two seats", tag: "Weekend" }, { name: "Long saloon", note: "Four seats", tag: "Wedding" }, { name: "Classic car", note: "Four seats", tag: "Wedding", price: "₹25,000" }, { name: "Sports car", note: "Two seats", tag: "Weekend" }), asked: "choose" }],
        "This car": [{ kind: "detail", variant: "split", title: "Your choice", choices: ["Ribbon and flowers", "Delivery to the door"], button: "Choose dates", goto: "Dates", topics: ["driver"], swaps: [{ topic: "driver", option: "Always with a driver", text: "A driver comes with this car." }, { topic: "driver", option: "People choose", choices: ["With a driver", "Ribbon and flowers", "Delivery to the door"] }] }],
        Dates: [{ kind: "schedule", variant: "range", size: "wide", title: "From and until", button: "Send request", goto: "Request" }, { kind: "summary", variant: "bar", size: "narrow", title: "Your request" }, { kind: "text", variant: "plain", title: "At pick-up", items: items({ name: "Papers", note: "Bring your driving licence" }, { name: "Keys", note: "You get them at the desk" }), topics: ["licence"], swaps: [{ topic: "driver", option: "Always with a driver", hide: true }] }],
        Request: [{ kind: "confirm", variant: "plain", title: "Request ready", text: "Trusted by 500+ happy couples" }],
      }),
    },
  },
  photos: {
    project: project("photos", "Wedding photography portfolio", "I am a wedding photographer. I need a portfolio website that shows my photos. Keep it romantic.", [
      fact("show", "confirmed", "A website that shows my photos", "shows my photos"), fact("mood", "unclear", "romantic", "romantic"), fact("contact-way", "missing", "How couples get in touch"),
    ]),
    raw: {
      surface: "page",
      flaws: [flaw("mood", "Photo style", "Every photo in black and white", "Which photos feel romantic to you?", ["Warm and golden", "Bright and candid"], "photos", "romantic"), flaw("contact-way", "Getting in touch", "Couples fill in a long form", "How should couples reach you?", ["A short form", "A message on the phone"], "contact")],
      layout: layout("light plain serif sharp airy none", { style: "editorial", picture: "people", photo: "gray", heading: "Wedding photographs", looks: [{ topic: "mood", option: "Warm and golden", tone: "warm", accent: "red", photo: "warm" }, { topic: "mood", option: "Bright and candid", photo: "natural" }] }, {
        Home: [{ kind: "gallery", variant: "masonry", title: "Weddings", items: items({ name: "Morning light", tag: "Getting ready" }, { name: "The rings", tag: "Ceremony" }, { name: "First look", tag: "Ceremony" }, { name: "Dancing", tag: "Party" }, { name: "Quiet moment", tag: "Party" }, { name: "Garden", tag: "Getting ready" }), topics: ["mood"], asked: "show" }, { kind: "text", variant: "questions", size: "narrow", title: "Before you ask", items: items({ name: "How many photos do we get?", note: "Your answer goes here" }, { name: "Do you travel?", note: "Your answer goes here" }) }, { kind: "form", variant: "steps", size: "wide", title: "Tell me about your day", items: items({ name: "Where is it?", tag: "text" }, { name: "What do you need?", tag: "choice", choices: ["Whole day", "Ceremony only"] }, { name: "Anything I should know?", tag: "long" }), button: "Finish", topics: ["contact-way"], swaps: [{ topic: "contact-way", option: "A short form", items: items({ name: "Your date", tag: "text" }, { name: "Your message", tag: "long" }) }, { topic: "contact-way", option: "A message on the phone", hide: true }] }],
      }),
    },
  },
  hospital: {
    project: project("hospital", "Hospital appointments", "Our hospital needs an application. Patients choose a department and book an appointment. Reception must see who has arrived.", [
      fact("appointment", "confirmed", "Patients book an appointment", "book an appointment"), fact("reception", "confirmed", "Reception must see who has arrived", "Reception must see who has arrived"), fact("doctor", "missing", "Choosing a doctor"), fact("late", "missing", "Patients who are late"),
    ]),
    raw: {
      surface: "app",
      flaws: [flaw("doctor", "Choosing a doctor", "Patients cannot choose the doctor", "May patients choose a doctor?", ["They choose", "The hospital decides"], "list"), flaw("late", "Late patients", "A late patient loses the place", "What happens when someone is late?", ["Moved to the end", "Reception decides"], "list")],
      layout: layout("light teal sans soft normal side", { style: "corporate", picture: "none", heading: "Appointments" }, {
        Department: [{ kind: "catalogue", variant: "rows", title: "Where do you need to go?", search: true, goto: "Time", items: items({ name: "Eyes", tag: "Clinic" }, { name: "Children", tag: "Clinic" }, { name: "Bones and joints", tag: "Clinic" }, { name: "Blood test", tag: "Tests" }, { name: "Scan", tag: "Tests" }), topics: ["doctor"], swaps: [{ topic: "doctor", option: "They choose", text: "Pick a department, then a doctor." }] }],
        Time: [{ kind: "schedule", variant: "month", size: "wide", title: "Day and time", choices: ["09:30", "10:30", "15:00"], button: "Confirm visit", goto: "Visit", asked: "appointment" }, { kind: "summary", variant: "panel", size: "narrow", title: "Your visit" }],
        Visit: [{ kind: "confirm", variant: "ticket", title: "Your visit" }, { kind: "tracker", variant: "line", title: "On the day", items: items("Arrive", "Wait", "See the doctor", "Leave") }],
        Reception: [{ kind: "dashboard", variant: "table", title: "Patients today", choices: ["Expected", "Arrived", "Seen"], items: items({ name: "Patient A", note: "09:30, Eyes", tag: "Expected" }, { name: "Patient B", note: "10:30, Scan", tag: "Arrived" }, { name: "Dr. Kumar", note: "15:00", tag: "Expected" }), topics: ["late"], asked: "reception", swaps: [{ topic: "late", option: "Moved to the end", choices: ["Expected", "Arrived", "Late, at the end", "Seen"] }] }],
      }),
    },
  },
  bees: {
    project: project("bees", "Beekeeper hive log", "I keep bees on several farms. I want to note what I see at each hive and know which hives need attention.", [
      fact("note", "confirmed", "Note what I see at each hive", "note what I see at each hive"), fact("attention", "confirmed", "Know which hives need attention", "know which hives need attention"), fact("offline", "missing", "Use without internet"), fact("who", "missing", "Who else uses it"),
    ]),
    raw: {
      surface: "app",
      flaws: [flaw("offline", "Without internet", "It only works with internet", "Is there internet at the hives?", ["Often not", "Always"], "notice"), flaw("who", "Who uses it", "Only one person can use it", "Who else writes notes?", ["Only me", "My helpers too"], "access")],
      layout: layout("soft green sans sharp tight steps", { style: "functional", picture: "none", heading: "Hive log" }, {
        Hives: [{ kind: "dashboard", variant: "columns", title: "Which hive first?", choices: ["Fine", "Watch", "Act now"], items: items({ name: "Hive 1", note: "Farm A", tag: "Fine" }, { name: "Hive 2", note: "Farm A", tag: "Act now" }, { name: "Hive 3", note: "Farm B", tag: "Watch" }), button: "Write a note", goto: "Note", topics: ["who"], asked: "attention", swaps: [{ topic: "who", option: "My helpers too", items: items({ name: "Hive 1", note: "Farm A, Helper A", tag: "Fine" }, { name: "Hive 2", note: "Farm A, Helper B", tag: "Act now" }, { name: "Hive 3", note: "Farm B, you", tag: "Watch" }) }] }],
        Note: [{ kind: "form", variant: "steps", title: "What do you see?", items: items({ name: "Queen seen", tag: "choice", choices: ["Yes", "No", "Not sure"] }, { name: "Frames with honey", tag: "number" }, { name: "Anything odd?", tag: "long" }), button: "Keep note", goto: "Season", topics: ["offline"], asked: "note" }],
        Season: [{ kind: "tracker", variant: "list", size: "wide", title: "Through the season", items: items("Wake up", "Grow", "Harvest", "Winter") }, { kind: "summary", variant: "bar", size: "narrow", title: "Last note" }],
      }),
    },
  },
};
