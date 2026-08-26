import "server-only"

import { redirect } from "next/navigation"
import { cache } from "react"

import { auth } from "@/lib/auth"

export const getSession = cache(async () => {
  return await auth()
})

export const getCurrentUser = cache(async () => {
  const session = await getSession()
  if (!session?.user?.id) return null
  return session.user
})

export async function requireUser() {
  const user = await getCurrentUser()
  if (!user) {
    redirect("/sign-in")
  }
  return user
}

export async function requireUserId() {
  const user = await requireUser()
  return user.id
}
