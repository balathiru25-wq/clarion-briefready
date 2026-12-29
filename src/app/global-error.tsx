"use client";

/** The last resort, when even the page frame fails. It brings its own styles because nothing else has loaded. */
export default function GlobalError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <html lang="en">
      <body style={{ margin: 0, minHeight: "100dvh", display: "grid", placeContent: "center", padding: 24, fontFamily: "system-ui, sans-serif", background: "#f7f8fa", color: "#141519" }}>
        <title>Brief Ready</title>
        <h1 style={{ fontSize: 24, margin: 0 }}>Brief Ready could not start</h1>
        <p style={{ maxWidth: 420, lineHeight: 1.6, color: "#626872" }}>Your projects are still saved. Try once more, or reload the page.</p>
        <button onClick={() => retry()} style={{ width: "fit-content", minHeight: 44, padding: "0 16px", border: 0, borderRadius: 8, background: "#315efb", color: "#fff", font: "inherit", fontWeight: 500, cursor: "pointer" }}>Try again</button>
      </body>
    </html>
  );
}
