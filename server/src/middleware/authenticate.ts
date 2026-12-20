import type { RequestHandler } from 'express'
import { clerkClient, getAuth } from '@clerk/express'
import { env } from '../config/env.js'
import { User } from '../models/User.js'
import { HttpError } from './errorHandler.js'

type ClerkProfile = { email: string; name: string; avatarUrl: string | null }

const isDuplicateKey = (error: unknown) => typeof error === 'object' && error !== null && 'code' in error && error.code === 11000

async function loadClerkProfile(clerkId: string): Promise<ClerkProfile> {
  const clerkUser = await clerkClient.users.getUser(clerkId)
  const primary = clerkUser.emailAddresses.find((address) => address.id === clerkUser.primaryEmailAddressId)
  const verified = primary?.verification?.status === 'verified' ? primary : clerkUser.emailAddresses.find((address) => address.verification?.status === 'verified')
  const name = [clerkUser.firstName, clerkUser.lastName].filter(Boolean).join(' ').trim() || clerkUser.username || verified?.emailAddress.split('@')[0] || 'Learner'
  return {
    // Only a verified address may claim an existing account. Without one, the learner gets a fresh record.
    email: verified?.emailAddress.toLowerCase() ?? `${clerkId.toLowerCase()}@no-email.invalid`,
    name: name.slice(0, 100),
    avatarUrl: clerkUser.hasImage ? clerkUser.imageUrl : null,
  }
}

/** Finds the learner record for a Clerk user, linking a pre-Clerk account by verified email or creating one. */
export async function resolveLearner(clerkId: string): Promise<string> {
  const linked = await User.findOne({ clerkId }).select('_id').lean()
  if (linked) return linked._id.toString()

  const profile = await loadClerkProfile(clerkId)
  try {
    // Clerk emails are unique and verified, so the verified owner of this address takes over the record.
    const user = await User.findOneAndUpdate(
      { email: profile.email },
      { $set: { clerkId }, $setOnInsert: { email: profile.email, name: profile.name, avatarUrl: profile.avatarUrl } },
      { upsert: true, new: true, runValidators: true, setDefaultsOnInsert: true },
    ).select('_id').lean()
    return user!._id.toString()
  } catch (error) {
    // A parallel first request created the record first.
    if (!isDuplicateKey(error)) throw error
    const existing = await User.findOne({ clerkId }).select('_id').lean()
    if (!existing) throw error
    return existing._id.toString()
  }
}

export const authenticate: RequestHandler = async (request, _response, next) => {
  if (!env.clerkConfigured) {
    next(new HttpError(503, 'Accounts are not configured on this server yet. Your guest progress stays on this device.'))
    return
  }
  const { userId: clerkId } = getAuth(request)
  if (!clerkId) {
    next(new HttpError(401, 'Sign in to sync your learning'))
    return
  }
  try {
    request.auth = { userId: await resolveLearner(clerkId), clerkId }
    next()
  } catch (error) {
    next(error)
  }
}
