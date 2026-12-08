import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Dashboard | RENEW 360",
  description: "Connecting the pieces of healthcare after incarceration.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="antialiased">
      <body className="bg-canvas font-sans text-navy">{children}</body>
    </html>
  );
}
