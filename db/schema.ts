import { relations } from "drizzle-orm"
import {
  index,
  integer,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core"

const id = text("id")
  .primaryKey()
  .$defaultFn(() => crypto.randomUUID())

const timestamps = {
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date())
    .$onUpdate(() => new Date()),
}

export const users = sqliteTable(
  "users",
  {
    id,
    name: text("name").notNull(),
    email: text("email").notNull(),
    passwordHash: text("password_hash").notNull(),
    ...timestamps,
  },
  (table) => [uniqueIndex("users_email_unique").on(table.email)]
)

export const resumes = sqliteTable(
  "resumes",
  {
    id,
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    content: text("content").notNull(),
    sourceFileName: text("source_file_name"),
    sourceMimeType: text("source_mime_type"),
    ...timestamps,
  },
  (table) => [index("resumes_user_id_idx").on(table.userId)]
)

export const jobDescriptions = sqliteTable(
  "job_descriptions",
  {
    id,
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    company: text("company"),
    description: text("description").notNull(),
    ...timestamps,
  },
  (table) => [index("job_descriptions_user_id_idx").on(table.userId)]
)

export const usersRelations = relations(users, ({ many }) => ({
  resumes: many(resumes),
  jobDescriptions: many(jobDescriptions),
}))

export const resumesRelations = relations(resumes, ({ one }) => ({
  user: one(users, { fields: [resumes.userId], references: [users.id] }),
}))

export const jobDescriptionsRelations = relations(
  jobDescriptions,
  ({ one }) => ({
    user: one(users, {
      fields: [jobDescriptions.userId],
      references: [users.id],
    }),
  })
)

export type User = typeof users.$inferSelect
export type NewUser = typeof users.$inferInsert
export type Resume = typeof resumes.$inferSelect
export type NewResume = typeof resumes.$inferInsert
export type JobDescription = typeof jobDescriptions.$inferSelect
export type NewJobDescription = typeof jobDescriptions.$inferInsert
