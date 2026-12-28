import type { NextConfig } from "next"

const isProd = process.env.NODE_ENV === "production"
const desktopBuild = process.env.UNIMQ_DESKTOP_BUILD === "1"
const internalHost = process.env.TAURI_DEV_HOST || "127.0.0.1"

const nextConfig: NextConfig = {
  ...(desktopBuild && {
    output: "standalone",
    outputFileTracingIncludes: {
      "/*": [
        "./app/database/UniMQ_Schema_v1.0.sql",
        "./node_modules/better-sqlite3/build/Release/*.node",
        "./node_modules/@napi-rs/keyring-*/**/*",
      ],
    },
  }),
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
