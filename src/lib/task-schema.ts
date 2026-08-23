import { z } from 'zod'

export const taskSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, 'Give this item a title.')
    .max(160, 'Keep the title under 160 characters.'),
  notes: z.string().trim().max(5000, 'Keep notes under 5,000 characters.'),
  category: z.string().trim().max(50, 'Keep the category under 50 characters.'),
  tags: z.string().max(300, 'Keep tags under 300 characters.'),
})

export type TaskFormData = z.infer<typeof taskSchema>

export const idSchema = z.object({
  id: z.number().int().min(1),
})

export type TaskId = z.infer<typeof idSchema>