import type { Metadata } from "next";
import { Inter, Orbitron, Space_Grotesk } from "next/font/google";
import { productName, productTagline } from "./dashboard-content";
import "./globals.css";

const body = Inter({ subsets: ["latin"], variable: "--font-body", display: "swap" });
const heading = Space_Grotesk({ subsets: ["latin"], variable: "--font-heading", display: "swap" });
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
