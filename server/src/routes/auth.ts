import { Router } from 'express'
import { User } from '../models/User.js'
import { authenticate } from '../middleware/authenticate.js'
import { HttpError } from '../middleware/errorHandler.js'

// Sign-in, sign-up, sessions, and password recovery are handled by Clerk in the browser.
export const authRouter = Router()

authRouter.get('/me', authenticate, async (request, response) => {
  const user = await User.findById(request.auth!.userId).lean()
  if (!user) throw new HttpError(404, 'Account not found')
  response.json({ data: { user: { id: user._id.toString(), name: user.name, email: user.email, avatarUrl: user.avatarUrl, createdAt: user.createdAt } } })
})
