import type { NextConfig } from "next"

const nextConfig: NextConfig = {
  serverExternalPackages: ["@napi-rs/keyring", "better-sqlite3"],
  devIndicators: false,
  async redirects() {
    return [
      { source: "/local-workbench", destination: "/connections", permanent: false },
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
