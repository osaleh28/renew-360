import type { Metadata } from "next";
import { productName, productTagline } from "./dashboard-content";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: productName, template: `%s | ${productName}` },
  description: productTagline,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="antialiased">
      <body className="bg-canvas font-sans text-navy">{children}</body>
    </html>
  );
}
