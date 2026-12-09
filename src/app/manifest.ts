import type { MetadataRoute } from "next";

// Telefoni "Lisa avakuvale" (#24): rakendus avaneb oma ikooniga ja ilma brauseri ribata.
// Ikoonid on public/ kaustas, lähtefail on public/icon.svg.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "KellelOn",
    short_name: "KellelOn",
    description: "Kellel on minu asjad? Laenatud asjade nimekiri.",
    lang: "et",
    start_url: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#ffffff",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      // Täispinnaline taust ja K turvaalas, nii et Android võib ikooni ise ümardada.
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
