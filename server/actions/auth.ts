"use server"

import { AuthError } from "next-auth"

import { signIn, signOut } from "@/lib/auth"
import { signInSchema, signUpSchema } from "@/lib/validations/auth"
import { createUser, getUserByEmail } from "@/server/services/users"

export type AuthActionState =
  | { ok: true }
  | {
      ok: false
      error?: string
      fieldErrors?: Record<string, string[] | undefined>
    }

export async function login(
  _prevState: AuthActionState | null,
  formData: FormData
): Promise<AuthActionState> {
  const parsed = signInSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  })

  if (!parsed.success) {
    return { ok: false, fieldErrors: parsed.error.flatten().fieldErrors }
  }

  try {
    await signIn("credentials", {
      email: parsed.data.email,
      password: parsed.data.password,
      redirectTo: "/home",
    })
  } catch (error) {
    if (error instanceof AuthError) {
      return { ok: false, error: "Invalid email or password." }
    }
    throw error
  }

  return { ok: true }
}

export async function register(
  _prevState: AuthActionState | null,
  formData: FormData
): Promise<AuthActionState> {
  const parsed = signUpSchema.safeParse({
    name: formData.get("name"),
    email: formData.get("email"),
    password: formData.get("password"),
  })

  if (!parsed.success) {
    return { ok: false, fieldErrors: parsed.error.flatten().fieldErrors }
  }

  const existing = await getUserByEmail(parsed.data.email)
  if (existing) {
    return { ok: false, error: "An account with this email already exists." }
  }

  try {
    await createUser(parsed.data)
    await signIn("credentials", {
      email: parsed.data.email,
      password: parsed.data.password,
      redirectTo: "/home",
    })
  } catch (error) {
    if (error instanceof AuthError) {
      return { ok: false, error: "Unable to sign you in. Please try again." }
    }
    throw error
  }

  return { ok: true }
}

export async function logout(): Promise<void> {
  await signOut({ redirectTo: "/sign-in" })
}
