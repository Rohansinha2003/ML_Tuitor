import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import request from 'supertest'
import { MongoMemoryServer } from 'mongodb-memory-server'
import type { Request } from 'express'

// Stands in for Clerk: a bearer token "user_*" is a valid session for that Clerk user id.
type ClerkProfile = { email: string; verified: boolean; firstName: string | null; lastName: string | null }
const clerkUsers = new Map<string, ClerkProfile>()
vi.mock('@clerk/express', () => ({
  clerkMiddleware: () => (req: Request & { clerkUserId?: string | null }, _res: unknown, next: () => void) => {
    const [scheme, token] = (req.get('authorization') ?? '').split(' ')
    req.clerkUserId = scheme === 'Bearer' && token?.startsWith('user_') && clerkUsers.has(token) ? token : null
    next()
  },
  getAuth: (req: Request & { clerkUserId?: string | null }) => ({ userId: req.clerkUserId ?? null }),
  clerkClient: { users: { getUser: async (id: string) => {
    const profile = clerkUsers.get(id)!
    return {
      id,
      firstName: profile.firstName,
      lastName: profile.lastName,
      username: null,
      hasImage: false,
      imageUrl: '',
      primaryEmailAddressId: 'email_1',
      emailAddresses: [{ id: 'email_1', emailAddress: profile.email, verification: { status: profile.verified ? 'verified' : 'unverified' } }],
    }
  } } },
}))

process.env.NODE_ENV = 'test'
process.env.MONGODB_URI = ''
process.env.CLIENT_ORIGIN = 'http://localhost:5173'
process.env.CLERK_SECRET_KEY = 'sk_test_integration'
process.env.CLERK_PUBLISHABLE_KEY = 'pk_test_integration'

let mongo: MongoMemoryServer
let app: (typeof import('../src/app.js'))['app']
let User: (typeof import('../src/models/User.js'))['User']
let disconnect: () => Promise<void>

let nextId = 0
function clerkUser(email = `learner${nextId}@example.com`, { verified = true, name = 'Ada Lovelace' } = {}) {
  const id = `user_${++nextId}`
  const [firstName, ...rest] = name.split(' ')
  clerkUsers.set(id, { email, verified, firstName, lastName: rest.join(' ') || null })
  return { id, auth: { Authorization: `Bearer ${id}` } }
}

beforeAll(async () => {
  mongo = await MongoMemoryServer.create()
  const database = await import('../src/database.js')
  await database.connectDatabase(mongo.getUri('deepnova-test'))
  disconnect = database.disconnectDatabase
  app = (await import('../src/app.js')).app
  User = (await import('../src/models/User.js')).User
  await User.init()
}, 120_000)

afterAll(async () => {
  await disconnect()
  await mongo.stop()
})

beforeEach(async () => {
  clerkUsers.clear()
  await User.deleteMany({})
})

describe('Clerk accounts', () => {
  it('creates a learner record on the first signed-in request and reuses it afterwards', async () => {
    const { auth } = clerkUser('ada@example.com')
    const me = await request(app).get('/api/auth/me').set(auth).expect(200)
    expect(me.body.data.user).toMatchObject({ name: 'Ada Lovelace', email: 'ada@example.com' })
    await request(app).get('/api/auth/me').set(auth).expect(200)
    expect(await User.countDocuments({})).toBe(1)
    await request(app).get('/api/health').expect(200)
  })

  it('creates exactly one record when the first requests arrive together', async () => {
    const { auth } = clerkUser('parallel@example.com')
    await Promise.all([1, 2, 3, 4].map(() => request(app).get('/api/progress').set(auth).expect(200)))
    expect(await User.countDocuments({})).toBe(1)
  })

  it('links an account from before Clerk by verified email, keeping its progress', async () => {
    const legacy = await User.create({ name: 'Old Account', email: 'returning@example.com' })
    await request(app).get('/api/progress').expect(401)
    const { id, auth } = clerkUser('Returning@Example.com')
    await request(app).put('/api/notes/perceptrons').set(auth).send({ content: 'kept' }).expect(200)
    const linked = await User.findById(legacy._id)
    expect(linked?.clerkId).toBe(id)
    expect(linked?.name).toBe('Old Account')
    expect(await User.countDocuments({})).toBe(1)
  })

  it('never lets an unverified Clerk email claim an existing account', async () => {
    const legacy = await User.create({ name: 'Owner', email: 'owner@example.com' })
    const { auth } = clerkUser('owner@example.com', { verified: false })
    await request(app).put('/api/notes/perceptrons').set(auth).send({ content: 'squatter' }).expect(200)
    expect((await User.findById(legacy._id))?.clerkId).toBeUndefined()
    expect(await User.countDocuments({})).toBe(2)
  })

  it('rejects requests without a valid Clerk session', async () => {
    await request(app).get('/api/progress').expect(401)
    await request(app).get('/api/progress').set('Authorization', 'Bearer forged-token').expect(401)
  })
})

describe('learning data', () => {
  it('imports guest progress without overwriting account data', async () => {
    const { auth } = clerkUser()
    await request(app).put('/api/notes/linear-regression').set(auth).send({ content: 'account note' }).expect(200)
    await request(app).post('/api/bookmarks').set(auth).send({ lessonSlug: 'perceptrons' }).expect(201)
    await request(app).put('/api/progress/transformers').set(auth).send({ isCompleted: true }).expect(200)

    const payload = { completed: ['transformers', 'neural-networks', 'not-a-real-lesson'], bookmarks: ['perceptrons', 'optimizers'], notes: { 'linear-regression': 'guest note', 'gradient-descent': 'guest gradient note' }, activity: ['2026-11-01', '2026-11-02'] }
    await request(app).post('/api/progress/import').set(auth).send(payload).expect(200)
    await request(app).post('/api/progress/import').set(auth).send(payload).expect(200)

    const progress = await request(app).get('/api/progress').set(auth).expect(200)
    expect(progress.body.data.progress.filter((item: { isCompleted: boolean }) => item.isCompleted).map((item: { lessonSlug: string }) => item.lessonSlug).sort()).toEqual(['neural-networks', 'transformers'])
    expect(progress.body.data.activity.sort()).toEqual(['2026-11-01', '2026-11-02'])
    const bookmarks = await request(app).get('/api/bookmarks').set(auth).expect(200)
    expect(bookmarks.body.data.bookmarks).toHaveLength(2)
    const kept = await request(app).get('/api/notes/linear-regression').set(auth).expect(200)
    expect(kept.body.data.note.content).toBe('account note')
    const added = await request(app).get('/api/notes/gradient-descent').set(auth).expect(200)
    expect(added.body.data.note.content).toBe('guest gradient note')
  })

  it('returns the dashboard shape the client reads', async () => {
    const { auth } = clerkUser()
    await request(app).post('/api/progress/neural-networks/accessed').set(auth).send({ day: '2026-11-04' }).expect(200)
    const dashboard = await request(app).get('/api/progress/dashboard').set(auth).expect(200)
    expect(dashboard.body.data.continueLearning.slug).toBe('neural-networks')
    const progress = await request(app).get('/api/progress').set(auth).expect(200)
    expect(progress.body.data.activity).toEqual(['2026-11-04'])
  })

  it('scores a correct quiz answer as one out of one, and finds the best attempt', async () => {
    const { auth } = clerkUser()
    const { findPublishedLesson } = await import('../src/catalog.js')
    const answer = findPublishedLesson('transformers')!.quiz.answer
    const attempt = await request(app).post('/api/quizzes/attempts').set(auth).send({ lessonSlug: 'transformers', selectedIndex: answer }).expect(201)
    expect(attempt.body.data.attempt).toMatchObject({ score: 1, totalQuestions: 1 })
    const list = await request(app).get('/api/quizzes/attempts').set(auth).expect(200)
    expect(list.body.data.best).toHaveLength(1)
  })

  it('keeps users’ data apart', async () => {
    const first = clerkUser('first@example.com')
    const second = clerkUser('second@example.com')
    await request(app).put('/api/notes/perceptrons').set(first.auth).send({ content: 'private' }).expect(200)
    const other = await request(app).get('/api/notes/perceptrons').set(second.auth).expect(200)
    expect(other.body.data.note).toBeNull()
  })
})
