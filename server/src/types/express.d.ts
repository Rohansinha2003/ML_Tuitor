declare global {
  namespace Express {
    interface Request {
      /** Set by `authenticate`: the learner's database id and their Clerk user id. */
      auth?: { userId: string; clerkId: string }
    }
  }
}

export {}
