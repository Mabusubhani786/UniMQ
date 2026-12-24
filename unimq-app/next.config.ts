import type { NextConfig } from "next"

const nextConfig: NextConfig = {
  serverExternalPackages: ["@napi-rs/keyring"],
  devIndicators: false,
  async redirects() {
    return [
      {
        source: "/connections/:profileId",
        destination: "/connections",
        permanent: false,
      },
    ]
  },
  experimental: {
    mcpServer: false,
  },
}

export default nextConfig
