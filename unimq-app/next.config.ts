import type { NextConfig } from "next"

const nextConfig: NextConfig = {
  serverExternalPackages: ["@napi-rs/keyring", "better-sqlite3"],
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
