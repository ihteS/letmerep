import { readFileSync } from 'node:fs';
import { z } from 'zod';

const schema = z.object({
  DATABASE_URL: z.string().url(),
  PGSSL: z.enum(['true', 'false']).default('false'),
  SUPABASE_URL: z.string().url(),
  SUPABASE_PUBLISHABLE_KEY: z.string().min(1),
  SUPABASE_JWT_AUDIENCE: z.string().default('authenticated'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
});

export type Config = z.infer<typeof schema>;

export function readConfig(env: NodeJS.ProcessEnv = process.env): Config {
  return schema.parse(env);
}

export function databaseOptions(config = readConfig()) {
  const url = new URL(config.DATABASE_URL);
  const supabase = url.hostname.endsWith('.pooler.supabase.com') ||
    /^db\.[a-z0-9]+\.supabase\.co$/.test(url.hostname);
  const connectionString = config.DATABASE_URL;
  if (!supabase && config.PGSSL !== 'true') return { connectionString };

  // node-postgres lets URI SSL parameters override the supplied TLS options.
  for (const name of ['ssl', 'sslmode', 'sslrootcert', 'sslkey', 'sslcert']) {
    url.searchParams.delete(name);
  }
  const ca = supabase
    ? readFileSync(new URL('../certs/prod-ca-2021.crt', import.meta.url), 'utf8')
    : undefined;
  return { connectionString: url.href, ssl: { rejectUnauthorized: true, ca } };
}
