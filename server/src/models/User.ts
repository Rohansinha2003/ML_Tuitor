import { Schema, model, type InferSchemaType } from 'mongoose'

// Identity lives in Clerk. This record anchors a learner's progress, bookmarks, notes, and quiz attempts.
// Accounts from before Clerk keep their _id; clerkId is set the first time they sign in through Clerk.
const userSchema = new Schema({
  clerkId: { type: String, default: undefined },
  name: { type: String, required: true, trim: true, minlength: 1, maxlength: 100 },
  email: { type: String, required: true, trim: true, lowercase: true, maxlength: 254 },
  avatarUrl: { type: String, default: null, maxlength: 2048 },
  activityDays: { type: [String], select: false, default: undefined },
}, { timestamps: true })

userSchema.index({ email: 1 }, { unique: true })
userSchema.index({ clerkId: 1 }, { unique: true, sparse: true })
export type UserRecord = InferSchemaType<typeof userSchema>
export const User = model('User', userSchema)
