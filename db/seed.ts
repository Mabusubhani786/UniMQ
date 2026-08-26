import { hash } from "bcryptjs"

import { db } from "./index"
import { users } from "./schema"

async function main() {
  const passwordHash = await hash("password123", 12)

  await db
    .insert(users)
    .values({
      name: "Demo User",
      email: "demo@resumefit.dev",
      passwordHash,
    })
    .onConflictDoNothing()

  console.log("Seeded demo user -> demo@resumefit.dev / password123")
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error)
    process.exit(1)
  })
