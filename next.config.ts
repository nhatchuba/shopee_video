import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: {
    // Increase body size limit for video uploads
    bodySizeLimit: '100mb',
  },
};

export default nextConfig;
