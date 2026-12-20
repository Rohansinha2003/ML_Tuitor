import { beforeAll, describe, expect, it } from 'vitest'
import request from 'supertest'
import { Types } from 'mongoose'
import { Bookmark } from '../src/models/Bookmark.js'
import { LessonProgress } from '../src/models/LessonProgress.js'
import { QuizAttempt } from '../src/models/QuizAttempt.js'

process.env.PORT = '5000'
process.env.NODE_ENV = 'test'
process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/deepnova-test'
process.env.CLIENT_ORIGIN = 'http://localhost:5173'
process.env.CLERK_SECRET_KEY = ''
process.env.CLERK_PUBLISHABLE_KEY = ''
process.env.VITE_CLERK_PUBLISHABLE_KEY = ''

let app: (typeof import('../src/app.js'))['app']
beforeAll(async () => {
  app = (await import('../src/app.js')).app
})

describe('API security boundaries', () => {
  it('reports degraded health when the database is not connected', async () => {
    const response = await request(app).get('/api/health').expect(503)
    expect(response.body.data).toMatchObject({ status: 'degraded', database: 'disconnected', auth: 'not-configured' })
  })

  it('only trusts its own origins for credentialed requests', async () => {
    const { isTrustedOrigin } = await import('../src/middleware/origin.js')
    expect(isTrustedOrigin('http://localhost:5173')).toBe(true)
    expect(isTrustedOrigin('https://ml-tuitor.vercel.app')).toBe(true)
    expect(isTrustedOrigin('https://attacker.vercel.app')).toBe(false)
    expect(isTrustedOrigin('https://ml-tuitor.vercel.app.evil.com')).toBe(false)
  })

  it('explains that accounts are unavailable when Clerk is not configured', async () => {
    const response = await request(app).get('/api/progress').expect(503)
    expect(response.body.error).toMatch(/not configured/)
  })

  it('no longer serves the old password and Google endpoints', async () => {
    await request(app).post('/api/auth/login').send({ email: 'a@example.com', password: 'x' }).expect(404)
    await request(app).get('/api/auth/google').expect(404)
  })

  it('enforces per-user progress and bookmark uniqueness in schema indexes', () => {
    const progressIndexes = LessonProgress.schema.indexes()
    const bookmarkIndexes = Bookmark.schema.indexes()
    expect(progressIndexes.some(([keys, options]) => keys.userId === 1 && keys.lessonSlug === 1 && options.unique)).toBe(true)
    expect(bookmarkIndexes.some(([keys, options]) => keys.userId === 1 && keys.lessonSlug === 1 && options.unique)).toBe(true)
  })

  it('rejects quiz scores greater than their question count', async () => {
    const attempt = new QuizAttempt({ userId: new Types.ObjectId(), lessonSlug: 'neural-networks', score: 2, totalQuestions: 1 })
    await expect(attempt.validate()).rejects.toThrow(/Score cannot exceed total questions/)
  })
})
