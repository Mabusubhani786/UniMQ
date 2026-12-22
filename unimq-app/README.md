# Next.js template

This is a Next.js template with shadcn/ui.

## Adding components

To add components to your app, run the following command:

```bash
npx shadcn@latest add button
```

This will place the ui components in the `components` directory.

## Using components

To use the components in your app, import them as follows:

```tsx
import { Button } from "@/components/ui/button";
```

## Local SQLite and API

Use Node.js 24 or newer. From this directory:

```bash
npm ci
npm run db:init
npm run dev
```

Open `http://localhost:3000/api/health` to check the SQLite connection. Hono runs inside the Next.js Node.js route handler. The health check uses Drizzle to verify the installed migration and returns the application table names in alphabetical order. It returns HTTP 503 when the database is unavailable.

By default, the database lives at `.data/unimq.sqlite`. Set `UNIMQ_DB_PATH` in `.env.local` to use another local file. Relative paths resolve from this directory. Run `npm run db:init` again to verify an existing UniMQ database without resetting it. Run `npm run db:test` to check fresh setup and preservation of existing data.

[Migration 001](app/database/UniMQ_Schema_v1.0.sql) owns table definitions, triggers, constraints, and seed data. Drizzle maps the tables that the Next.js API queries. This local setup uses unencrypted SQLite for development and verification. The desktop architecture requires its own encrypted store.
