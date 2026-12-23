import type { NextConfig } from "next"

const nextConfig: NextConfig = {
  serverExternalPackages: ["aedes", "@napi-rs/keyring"],
  devIndicators: false,
  experimental: {
    mcpServer: false,
  },
}

export default nextConfig
