import type { NextConfig } from "next"

const isProd = process.env.NODE_ENV === "production"
const internalHost = process.env.TAURI_DEV_HOST || "127.0.0.1"

const nextConfig: NextConfig = {
  images: {
    unoptimized: true,
  },
  assetPrefix: isProd ? undefined : `http://${internalHost}:3000`,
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
