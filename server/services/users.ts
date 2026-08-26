import "server-only"

import { compare, hash } from "bcryptjs"
import { eq } from "drizzle-orm"

import { db } from "@/db"
import { users, type User } from "@/db/schema"

export type PublicUser = Pick<User, "id" | "name" | "email" | "createdAt">

export async function hashPassword(password: string): Promise<string> {
  return hash(password, 12)
}

export async function verifyPassword(
  password: string,
  passwordHash: string
): Promise<boolean> {
  return compare(password, passwordHash)
}

export async function getUserByEmail(email: string) {
  const [user] = await db
    .select()
    .from(users)
    .where(eq(users.email, email))
    .limit(1)
  return user ?? null
}

export async function getUserById(id: string) {
  const [user] = await db.select().from(users).where(eq(users.id, id)).limit(1)
  return user ?? null
}

export async function createUser(input: {
  name: string
  email: string
  password: string
}) {
  const passwordHash = await hashPassword(input.password)

  const [user] = await db
    .insert(users)
    .values({
      name: input.name,
      email: input.email,
      passwordHash,
    })
    .returning()

  return user
}

export async function getPublicUserById(
  id: string
): Promise<PublicUser | null> {
  const user = await getUserById(id)
  if (!user) return null

  const { name, email, createdAt } = user
  return { id: user.id, name, email, createdAt }
}
