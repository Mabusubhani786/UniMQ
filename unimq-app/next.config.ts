import type { NextConfig } from "next"

const nextConfig: NextConfig = {
  serverExternalPackages: ["re2-wasm"],
  devIndicators: false,
  experimental: {
    mcpServer: false,
  },
}

export default nextConfig
