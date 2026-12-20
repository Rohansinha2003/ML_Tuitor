import { env } from '../config/env.js'

// Only this project's own hosts. A blanket *.vercel.app rule would also trust other people's deployments.
const trustedOrigins = new Set(
  [
    env.CLIENT_ORIGIN,
    'https://ml-tuitor.vercel.app',
    ...[process.env.VERCEL_URL, process.env.VERCEL_BRANCH_URL, process.env.VERCEL_PROJECT_PRODUCTION_URL]
      .filter(Boolean)
      .map((host) => `https://${host}`),
  ],
)

export function isTrustedOrigin(origin: string) {
  if (trustedOrigins.has(origin)) return true
  return env.NODE_ENV !== 'production' && /^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(origin)
}

/** Origins allowed to call the API and to present Clerk session tokens (checked against the token's azp claim). */
export function trustedOriginList() {
  return [...trustedOrigins]
}
