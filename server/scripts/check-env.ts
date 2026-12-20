// Checks every external service in server/.env against the real provider and prints what to fix.
// Read-only: it sends no email, creates no data, and never prints secret values.
import mongoose from 'mongoose'
import { createClerkClient } from '@clerk/express'
import { env } from '../src/config/env.js'

let failures = 0
const pass = (label: string, detail = '') => console.log(`  ok    ${label}${detail ? ` — ${detail}` : ''}`)
const skip = (label: string, detail: string) => console.log(`  skip  ${label} — ${detail}`)
const fail = (label: string, fix: string) => {
  failures += 1
  console.log(`  FAIL  ${label}\n        → ${fix}`)
}
const redact = (text: string) => text.replace(/:\/\/[^@\s]*@/g, '://***@')

async function checkDatabase() {
  console.log('MongoDB')
  if (!env.MONGODB_URI) return skip('MONGODB_URI', 'empty, so local dev uses an in-memory database that is erased on restart')
  try {
    await mongoose.connect(env.MONGODB_URI, { serverSelectionTimeoutMS: 10_000 })
    await mongoose.connection.db!.admin().ping()
    pass('connection', `database "${mongoose.connection.db!.databaseName}"`)
  } catch (error) {
    const message = redact(error instanceof Error ? error.message : String(error))
    if (/auth/i.test(message)) fail('authentication', 'Check the username and password in MONGODB_URI (URL-encode special characters).')
    else fail('connection', `Atlas → Network Access must allow this machine; Vercel needs 0.0.0.0/0. (${message.slice(0, 140)})`)
  } finally {
    await mongoose.disconnect()
  }
}

async function checkClerk() {
  console.log('Clerk')
  if (!env.CLERK_SECRET_KEY) fail('CLERK_SECRET_KEY', 'Empty. Copy it from Clerk Dashboard → Configure → API keys.')
  if (!env.CLERK_PUBLISHABLE_KEY) fail('CLERK_PUBLISHABLE_KEY', 'Empty. Set CLERK_PUBLISHABLE_KEY (or VITE_CLERK_PUBLISHABLE_KEY) from the same page.')
  if (!env.clerkConfigured) return
  const secretMode = env.CLERK_SECRET_KEY!.startsWith('sk_live_') ? 'live' : 'test'
  const publishableMode = env.CLERK_PUBLISHABLE_KEY!.startsWith('pk_live_') ? 'live' : 'test'
  if (secretMode !== publishableMode) fail('key pair', `The secret key is a ${secretMode} key but the publishable key is a ${publishableMode} key. Use both from the same instance.`)
  else pass('key pair', `${secretMode} instance`)
  if (env.NODE_ENV === 'production' && secretMode === 'test') console.log('  note  development keys in production show a Clerk development banner and have usage limits')
  try {
    const { totalCount } = await createClerkClient({ secretKey: env.CLERK_SECRET_KEY }).users.getUserList({ limit: 1 })
    pass('secret key accepted', `${totalCount} user(s)`)
  } catch (error) {
    fail('secret key', `Clerk rejected it. Copy it again from Clerk Dashboard → Configure → API keys. (${(error as { status?: number }).status ?? 'network error'})`)
  }
}

function checkApp() {
  console.log('App')
  pass('CLIENT_ORIGIN', env.CLIENT_ORIGIN)
}

checkApp()
await checkDatabase()
await checkClerk()
console.log(failures ? `\n${failures} problem(s) to fix.` : '\nEverything checks out.')
process.exit(failures ? 1 : 0)
