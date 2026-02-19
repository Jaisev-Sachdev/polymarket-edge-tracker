import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Allow fetching from Polymarket, XTracker, CoinGecko
  async headers() {
    return [
      {
        source: "/api/:path*",
        headers: [
          { key: "Access-Control-Allow-Origin", value: "*" },
          { key: "Cache-Control", value: "s-maxage=30, stale-while-revalidate=60" },
        ],
      },
    ];
  },
};

export default nextConfig;
