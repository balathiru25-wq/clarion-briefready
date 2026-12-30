import { ImageResponse } from "next/og";

export const alt = "Brief Ready. That's not what I meant. Catch misunderstandings before you build.";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function Image() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "center", padding: 88, background: "#101114", color: "#f5f1e8" }}>
        <div style={{ display: "flex", fontSize: 40, color: "#c4b5fd" }}>Brief Ready</div>
        <div style={{ display: "flex", marginTop: 28, fontSize: 116, lineHeight: 1, letterSpacing: -5, maxWidth: 1000 }}><span style={{ color: "#ff6547" }}>“That’s not what I meant.”</span></div>
        <div style={{ display: "flex", marginTop: 44, fontSize: 38 }}>Catch misunderstandings before you build.</div>
      </div>
    ),
    size,
  );
}
