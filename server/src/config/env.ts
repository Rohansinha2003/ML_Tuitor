import dotenv from 'dotenv'
import { z } from 'zod'

// Works from the repo root or from server/. Hosted platforms inject real variables and ship neither file.
dotenv.config({ path: ['.env.local', '.env', 'server/.env'], quiet: true })

// Production traffic must return to the stable project domain, not a per-deployment URL.
const vercelHost =
  process.env.VERCEL_ENV === 'production' && process.env.VERCEL_PROJECT_PRODUCTION_URL
    ? process.env.VERCEL_PROJECT_PRODUCTION_URL
    : process.env.VERCEL_URL
const defaultOrigin =
  (vercelHost ? `https://${vercelHost}` : undefined) ||
  (process.env.NODE_ENV === 'production' ? 'https://ml-tuitor.vercel.app' : 'http://localhost:5173')

const optional = z.string().optional().or(z.literal(''))

const schema = z.object({
  PORT: z.coerce.number().int().min(1).max(65535).default(5001),
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  MONGODB_URI: z.string().min(1).optional().or(z.literal('')),
  CLIENT_ORIGIN: z.preprocess((value) => value || undefined, z.string().url().default(defaultOrigin)).transform((value) => value.replace(/\/+$/, '')),
  CLERK_SECRET_KEY: optional,
  // The publishable key is public. The frontend reads it as VITE_CLERK_PUBLISHABLE_KEY, so accept that name too.
  CLERK_PUBLISHABLE_KEY: z.preprocess((value) => value || process.env.VITE_CLERK_PUBLISHABLE_KEY || '', optional),
})

const parsed = schema.safeParse(process.env)
if (!parsed.success) {
  const issues = parsed.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`).join('\n')
  throw new Error(`Invalid backend environment configuration:\n${issues}`)
}

const clerkConfigured = Boolean(parsed.data.CLERK_SECRET_KEY && parsed.data.CLERK_PUBLISHABLE_KEY)
if (!clerkConfigured && parsed.data.NODE_ENV !== 'test') {
  console.warn('Clerk is not configured: set CLERK_SECRET_KEY and CLERK_PUBLISHABLE_KEY. Signed-in features will return 503.')
}

export const env = {
  ...parsed.data,
  clerkConfigured,
}
