import { ImageResponse } from "next/og";

export const alt = "Brief Ready. That's not what I meant. Catch misunderstandings before you build.";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function Image() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "center", padding: 88, background: "#fbf7ef", color: "#1f1b16" }}>
        <div style={{ display: "flex", fontSize: 40, color: "#1e5b4f" }}>Brief Ready</div>
        <div style={{ display: "flex", marginTop: 28, fontSize: 76, lineHeight: 1.1, letterSpacing: -2, maxWidth: 960 }}><span style={{ background: "#ffe27a", padding: "2px 18px" }}>“That’s not what I meant.”</span></div>
        <div style={{ display: "flex", marginTop: 44, fontSize: 38 }}>Catch misunderstandings before you build.</div>
      </div>
    ),
    size,
  );
}
