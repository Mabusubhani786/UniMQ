import type { NextConfig } from "next"

const nextConfig: NextConfig = {
  devIndicators: false,
  experimental: {
    mcpServer: false,
  },
}

export default nextConfig
