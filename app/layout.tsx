import type { Metadata } from "next";
import { Atkinson_Hyperlegible_Next, Orbitron, Plus_Jakarta_Sans } from "next/font/google";
import { productName, productTagline } from "./dashboard-content";
import "./globals.css";

// Body text: designed by the Braille Institute so similar characters (I, l, 1 and O, 0) are easy to tell apart.
const body = Atkinson_Hyperlegible_Next({ subsets: ["latin"], variable: "--font-body", display: "swap", adjustFontFallback: false });
const heading = Plus_Jakarta_Sans({ subsets: ["latin"], variable: "--font-heading", display: "swap" });
const wordmark = Orbitron({ subsets: ["latin"], variable: "--font-wordmark", weight: ["600", "700"], display: "swap" });

export const metadata: Metadata = {
  title: { default: productName, template: `%s | ${productName}` },
  description: productTagline,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`antialiased ${body.variable} ${heading.variable} ${wordmark.variable}`}>
      <body className="bg-canvas font-sans text-navy">{children}</body>
    </html>
  );
}
