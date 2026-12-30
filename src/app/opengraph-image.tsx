import { ImageResponse } from "next/og";

export const alt = "Brief Ready. Every line of the brief points back to the client's words.";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function Image() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "center", padding: 88, background: "#fbf7ef", color: "#1f1b16" }}>
        <div style={{ display: "flex", fontSize: 40, color: "#1e5b4f" }}>Brief Ready</div>
        <div style={{ display: "flex", marginTop: 28, fontSize: 76, lineHeight: 1.1, letterSpacing: -2, maxWidth: 960 }}>What did your client ask for?</div>
        <div style={{ display: "flex", marginTop: 44, fontSize: 38 }}><span style={{ background: "#ffe27a", padding: "6px 14px" }}>Every line points back to their words</span></div>
      </div>
    ),
    size,
  );
}
