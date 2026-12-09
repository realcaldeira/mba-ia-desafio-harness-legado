import { z } from 'zod'

const schema = z.object({
  DATABASE_URL: z.string().default(''),
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  JWT_SECRET: z.string().min(1).default('dev-secret'),
  AI_MODE: z.enum(['fake', 'openai']).default('fake'),
  OPENAI_API_KEY: z.string().default(''),
  UPLOAD_DIR: z.string().min(1).default('/tmp/balcao/uploads'),
  CORS_ORIGIN: z.string().min(1).default('http://localhost:5173'),
  TRIAGE_INTERVAL_MS: z.coerce.number().int().positive().default(2000),
})

const parsed = schema.parse(process.env)

export const env = {
  ...parsed,
  CORS_ORIGINS: parsed.CORS_ORIGIN.split(',')
    .map((origin) => origin.trim())
    .filter(Boolean),
}

export function requireDatabaseUrl(): string {
  if (!env.DATABASE_URL) {
    throw new Error('DATABASE_URL não configurada')
  }
  return env.DATABASE_URL
}
