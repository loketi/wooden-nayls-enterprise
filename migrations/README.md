# Database migrations

Versioned SQL files applied deliberately, never automatically on deploy.

| File | Purpose |
| --- | --- |
| `0001_initial_schema.sql` | `categories`, `projects`, `products`, `media`, `settings`, constraints and indexes |

Apply to local development first:

```sh
npm run db:migrate:local
```

Then, when the change is reviewed, apply to a remote environment:

```sh
npm run db:migrate:demo
npm run db:migrate:production
```

After the schema is in place, load sample data:

```sh
npm run seed:demo
npm run reset:demo
```

`seed:demo` replaces only rows marked `is_sample = 1`; `reset:demo` deletes all
content rows on the demo database and reloads the samples. Neither script touches
production.

`publish_at` is stored as an ISO UTC timestamp. The database requires a value for
scheduled rows; the exact format and the Africa/Nairobi-to-UTC conversion are
validated in the application with zod before writes.
