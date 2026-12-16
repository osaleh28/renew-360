import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  experimental: {
    agentFeedback: true,
  },
  // The web addresses match the menu. Old addresses, from bookmarks and earlier links, forward to the new ones.
  redirects() {
    return [
      { source: "/handoff-intelligence", destination: "/my-documents", permanent: true },
      { source: "/discrepancies", destination: "/my-discrepancies", permanent: true },
      { source: "/visit-prep", destination: "/doctor-visit-prep", permanent: true },
      { source: "/medbridge", destination: "/health-passport", permanent: true },
    ];
  },
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
