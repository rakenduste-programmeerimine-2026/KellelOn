import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "KellelOn",
  description: "Kellel on minu asjad? Laenatud asjade nimekiri.",
  // iPhone'i avakuval (#24). Ikoon tuleb failist src/app/apple-icon.png.
  appleWebApp: { title: "KellelOn", statusBarStyle: "default" },
};

// Telefoni olekuriba värv sama mis lehe taust (globals.css --background).
export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#0a0a0a" },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="et">
      <body>{children}</body>
    </html>
  );
}
