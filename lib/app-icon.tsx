import { ImageResponse } from "next/og";

// Simple clock glyph on a gradient background, rendered without any external
// image/font assets so it works reliably in any deployment environment.
export function renderAppIcon(size: number) {
  const hand = (length: number, thickness: number, rotate: number) => (
    <div
      style={{
        position: "absolute",
        left: "50%",
        bottom: "50%",
        width: thickness,
        height: length,
        background: "#1e1b4b",
        borderRadius: thickness,
        transformOrigin: "bottom center",
        transform: `translateX(-50%) rotate(${rotate}deg)`,
      }}
    />
  );

  return new ImageResponse(
    (
      <div
        style={{
          width: size,
          height: size,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "linear-gradient(135deg, #6366f1 0%, #4338ca 100%)",
          borderRadius: size * 0.22,
        }}
      >
        <div
          style={{
            width: size * 0.62,
            height: size * 0.62,
            borderRadius: "50%",
            background: "#f8fafc",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            position: "relative",
          }}
        >
          {hand(size * 0.19, size * 0.045, 0)}
          {hand(size * 0.14, size * 0.045, 85)}
        </div>
      </div>
    ),
    { width: size, height: size }
  );
}
