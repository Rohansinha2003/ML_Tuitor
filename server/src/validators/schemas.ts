import { z } from 'zod'

const lessonSlug = z.string().trim().min(1).max(120).regex(/^[a-z0-9-]+$/)

const activityDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)

export const progressSchema = z.object({
  isCompleted: z.boolean().optional(),
  lastSection: z.string().trim().max(160).nullable().optional(),
  day: activityDay.optional(),
})
export const noteSchema = z.object({ content: z.string().max(20_000) })
export const quizAttemptSchema = z.object({ lessonSlug, selectedIndex: z.number().int().nonnegative() })
export const accessedSchema = z.object({ day: activityDay.optional() })
export const importProgressSchema = z.object({
  completed: z.array(lessonSlug).max(500).default([]),
  bookmarks: z.array(lessonSlug).max(500).default([]),
  notes: z.record(lessonSlug, z.string().max(20_000)).default({}),
  activity: z.array(activityDay).max(3660).default([]),
  lastLesson: lessonSlug.optional(),
})
export const listQuerySchema = z.object({ page: z.coerce.number().int().min(1).default(1), limit: z.coerce.number().int().min(1).max(100).default(20) })

export function parseSlug(value: unknown) {
  return lessonSlug.parse(value)
}
