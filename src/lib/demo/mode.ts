// The example project at /demo runs on the app's own screens and rules, apart from everything the visitor owns.
// While the address starts with /demo nothing is read from or written to this browser's projects, no account is opened and no request leaves the page.
export const inDemo = () => typeof window !== "undefined" && /^\/demo(?:\/|$)/.test(window.location?.pathname ?? "");
export const DEMO_ID = "example";
