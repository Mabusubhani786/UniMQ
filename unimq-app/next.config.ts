import type { NextConfig } from "next"

const nextConfig: NextConfig = {
  serverExternalPackages: ["aedes"],
  devIndicators: false,
  experimental: {
    mcpServer: false,
  },
}

export default nextConfig
