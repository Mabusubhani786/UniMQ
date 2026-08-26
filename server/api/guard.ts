import "server-only"

import { auth } from "@/lib/auth"

export async function getApiUser() {
  const session = await auth()
  if (!session?.user?.id) return null
  return session.user
}
