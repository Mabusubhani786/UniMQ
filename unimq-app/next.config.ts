import type { NextConfig } from "next"
import { isVercelDeployment } from "./lib/deployment"

const nextConfig: NextConfig = {
  serverExternalPackages: ["@napi-rs/keyring", "better-sqlite3"],
  devIndicators: false,
  async redirects() {
    if (isVercelDeployment()) {
      return ["/", "/connections/:path*", "/workbench/:path*", "/settings/:path*"].map(
        (source) => ({ source, destination: "/local-workbench", permanent: false })
      )
    }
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
