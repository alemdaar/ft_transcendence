import z from 'zod'
import { isHttpUrl } from '../utils/utils.js'

const INT_MAX = 2_147_483_647n
/**
 * generic fuction
 * Creates a Zod schema for validating positive 32-bit integers.
 * Accepts a numeric string and transforms it into a JavaScript number.
*/
const positiveInt = (name) => {

	const msg = `${name} must be a positive number.`

	return z.string({ error: msg })
		.refine((v) => /^\d+$/.test(v) && BigInt(v) >= 1n, { error: msg, abort: true })
		.refine((v) => BigInt(v) <= INT_MAX, { error: `${name} too big.` })
		.transform(Number)
}
// =========================================================================
// GROUPS SCHEMAS
// =========================================================================
export const GroupSchema = z.object({
	name: z.string().trim().min(3).max(30),
	type: z.enum(['general', 'team']),
	description: z.string().trim().max(300).optional(),
	memberLimit: z.number().int().positive().min(2).max(6).optional()
}).refine(
	(data) => data.type !== 'team' || data.memberLimit !== undefined,
	{
		error: "memberLimit is required for team groups",
		path: ["memberLimit"]
	}
).refine(
	(data) => data.type !== "general" || data.memberLimit === undefined,
	{
		error: "memberLimit is not allowed for general groups",
		path: ["memberLimit"]
	}
)

export const uptBodySchema = z.object({
	name: z.string().trim().min(3).max(30).optional(),
	description: z.string().trim().max(300).nullable().optional()
}).strict().refine(
	(data) => data.name !== undefined || data.description !== undefined,
	{ message: 'At least one field (name or description) is required.' }
)

export const pageQuerySchema = z.object({
	page: positiveInt("Page").optional(),
	search: z.string().trim().optional(),
	scope: z.enum(['mine', 'pending', 'discover']),
	type: z.enum(['team', 'general']).optional(),
	sort: z.enum(['newest', 'oldest']).optional()
})

export const idParamSchema = z.object({
	id: positiveInt("Id")
})
// =========================================================================
// REQUEST SCHEMAS
// =========================================================================
export const reqIdSchema = z.object({
	requestId: positiveInt("requestId")
})
// =========================================================================
// MEMBERS SCHEMAS
// =========================================================================
export const memberIdSchema = z.object({
	memberId: positiveInt('memberId')
})

export const roleBodySchema = z.object({
	role: z.enum(['MEMBER', 'ADMIN'])
})
// =========================================================================
// RESOURCES SCHEMAS
// =========================================================================
const ResourceCategoryEnum = z.enum([
	'TUTORIAL',
	'EXERCISE',
	'DOCUMENTATION',
	'OTHER'
])

export const addRscSchema = z.object({
	type: z.enum(['LINK', 'NOTE']),
    category: ResourceCategoryEnum,
    title: z.string().trim().min(2).max(120),
    description: z.string().trim().max(300)
	.transform((val) => (val === '' ? null : val)).nullable().optional(),
    content: z.string().trim().min(1),
}).refine(
  (data) => data.type !== 'LINK' || isHttpUrl(data.content),
  {
    error: 'Content not acceptable.',
    path: ['content'],
  }
)
.refine(
  (data) => data.type !== 'NOTE' || data.content.length <= 10000,
  {
    error: 'Note content cannot exceed 10,000 characters',
    path: ['content'],
  }
)

export const resourceQuerySchema = z.object({
  type: z.enum(['NOTE', 'LINK', 'FILE']).optional(),
  category: ResourceCategoryEnum.optional(),
})

export const resourceIdSchema = z.object({
	resourceId: positiveInt('resourceId')
})

export const updateResourceSchema = z.object({
	category: ResourceCategoryEnum.optional(),
	title: z.string().trim().min(2).max(120).optional(),
	description: z.string().trim().max(300)
	.transform((val) => (val === '' ? null : val)).nullable().optional(),
	content: z.string().trim().min(1).optional(),
}).strict().refine((data) => Object.keys(data).length > 0, {
	error: 'At least one field must be provided for update',
})

export const addFileResourceSchema = z.object({
	category: ResourceCategoryEnum,
	title: z.string().trim().min(2).max(120),
	description: z.string().trim().max(300)
	.transform((val) => (val === '' ? null : val)).nullable().optional(),
}).strict()

// =========================================================================
// MESSAGES SCHEMAS
// =========================================================================

export const messageQuerySchema = z.object({
	before: positiveInt('beforeQuery').optional(),
	limit: positiveInt('limitQuery')
	.refine((v) => v <= 100, { error: 'limit cannot exceed 100.' })
	.optional()
})