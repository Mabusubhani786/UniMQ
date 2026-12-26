import "./desktop.css"
import type { ReactNode } from "react"
import { ThemeProvider } from "@/components/theme-provider"
import { Toaster } from "@/components/ui/sonner"
import mark from "@/src-tauri/icons/icon.png"

export const metadata = {
  title: "UniMQ Desktop",
  icons: { icon: { url: mark.src, type: "image/png", sizes: "512x512" } },
}

export default function RootLayout({
  children,
}: Readonly<{ children: ReactNode }>) {
  return (
    <html
      lang="en"
      data-client-workbench=""
      suppressHydrationWarning
      className="font-sans antialiased [--font-geist-mono:monospace] [--font-inter:system-ui]"
    >
      <body>
        <ThemeProvider>{children}<Toaster /></ThemeProvider>
      </body>
    </html>
  )
}
