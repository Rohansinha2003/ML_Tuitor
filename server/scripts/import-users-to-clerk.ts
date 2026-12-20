// Copies accounts from before Clerk into Clerk, so learners keep signing in with the same email and password.
//
//   npx tsx server/scripts/import-users-to-clerk.ts            # dry run: prints the plan, changes nothing
//   npx tsx server/scripts/import-users-to-clerk.ts --apply    # creates or links the Clerk users
//
// Needs MONGODB_URI and CLERK_SECRET_KEY (the production instance's key to import into production).
// Each Clerk user gets the account's database id as its external_id, and the account gets the clerkId,
// so the next sign-in opens the same progress. Safe to run again: linked accounts are skipped.
import mongoose from 'mongoose'
import { createClerkClient } from '@clerk/express'
import { env } from '../src/config/env.js'

type LegacyUser = {
  _id: mongoose.Types.ObjectId
  name?: string
  email: string
  passwordHash?: string
  emailVerified?: boolean
  authProvider?: 'password' | 'google'
  clerkId?: string
}

const apply = process.argv.includes('--apply')
if (!env.MONGODB_URI) throw new Error('MONGODB_URI is empty')
if (!env.CLERK_SECRET_KEY) throw new Error('CLERK_SECRET_KEY is empty')

const clerk = createClerkClient({ secretKey: env.CLERK_SECRET_KEY })
const pause = () => new Promise((resolve) => setTimeout(resolve, 150)) // Stays well under Clerk's Backend API rate limit.
const counts = { linked: 0, created: 0, alreadyLinked: 0, skipped: 0, failed: 0 }

await mongoose.connect(env.MONGODB_URI, { serverSelectionTimeoutMS: 10_000 })
const users = mongoose.connection.db!.collection<LegacyUser>('users')
const all = await users.find({}, { projection: { name: 1, email: 1, passwordHash: 1, emailVerified: 1, authProvider: 1, clerkId: 1 } }).toArray()
console.log(`${all.length} account(s) in the database. ${apply ? 'Applying.' : 'Dry run: nothing will change. Pass --apply to import.'}\n`)

for (const user of all) {
  const label = `${user.email} (${user._id.toString()})`
  if (user.clerkId) { counts.alreadyLinked += 1; continue }
  // Clerk marks imported emails as verified. An email nobody ever confirmed could belong to someone else,
  // so leave it out: when the real owner signs up through Clerk, the API links this account by email.
  if (!user.emailVerified && user.authProvider !== 'google') {
    counts.skipped += 1
    console.log(`  skip    ${label}: email was never verified`)
    continue
  }
  try {
    const { data: existing } = await clerk.users.getUserList({ emailAddress: [user.email], limit: 1 })
    await pause()
    let clerkId = existing[0]?.id
    if (clerkId) {
      console.log(`  link    ${label} → existing Clerk user ${clerkId}`)
      counts.linked += 1
    } else {
      const [firstName, ...rest] = (user.name ?? '').trim().split(/\s+/)
      console.log(`  create  ${label}${user.passwordHash ? ' with password' : ' (Google, no password)'}`)
      counts.created += 1
      if (apply) {
        const created = await clerk.users.createUser({
          emailAddress: [user.email],
          externalId: user._id.toString(),
          firstName: firstName || undefined,
          lastName: rest.join(' ') || undefined,
          ...(user.passwordHash
            ? { passwordDigest: user.passwordHash, passwordHasher: 'bcrypt' as const }
            : { skipPasswordRequirement: true }),
        })
        clerkId = created.id
        await pause()
      }
    }
    if (apply && clerkId) await users.updateOne({ _id: user._id }, { $set: { clerkId } })
  } catch (error) {
    counts.failed += 1
    const detail = (error as { errors?: { longMessage?: string; message?: string }[] }).errors?.[0]
    console.log(`  FAIL    ${label}: ${detail?.longMessage ?? detail?.message ?? (error instanceof Error ? error.message : String(error))}`)
  }
}

await mongoose.disconnect()
console.log(`\nCreated ${counts.created}, linked ${counts.linked}, already linked ${counts.alreadyLinked}, skipped ${counts.skipped}, failed ${counts.failed}.${apply ? '' : ' (dry run)'}`)
process.exit(counts.failed ? 1 : 0)
