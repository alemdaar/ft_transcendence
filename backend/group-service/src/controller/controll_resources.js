import { db } from '../db.js'
import { unlink } from 'node:fs/promises'
import path from 'node:path'
import { fetchProfiles, handleError, isHttpUrl} from '../utils/utils.js'

export const addResource = async (req, res) => {
		const GID = req.params.id
		const UID = req.user.sub
		const {type, category, title, description, content} = req.body

		try {
				const resource = await db.resources.create({
						data: {
								groupID: GID,
								addedBy: UID,
								type: type,
								category: category,
								title: title,
								description: description,
								content: content
						}
				})
				return res.status(201).json({message: 'resource created succesfully.', resource})
		} catch (error) {
			console.error(error)
			return res.status(500).json({ error: 'Unexpected error, try later...' })
		}
}

export const getAllResources = async (req, res) => {
	const GID = req.params.id
	const { type, category } = req.query

	try {
		const items = await db.resources.findMany({
			where: {
				groupID: GID,
				...(type && { type }),
				...(category && { category }),
			},
			orderBy: { createdAt: 'desc' },
		})

		const resourcesWithProfiles = await fetchProfiles(req.headers.authorization, items, 'addedBy')
		return res.status(200).json(resourcesWithProfiles)
	} catch (error) {
		console.error(error)
		return res.status(500).json({ error: 'Unexpected error, try later...' })
	}
}

export const updateResources = async (req, res) => {
	const GID = req.params.id
	const UID = req.user.sub
	const RscID = req.params.resourceId
	const {category, title, description, content} = req.body

	try {
		const resource = await db.resources.findFirst({
			where: {
				id: RscID,
				groupID: GID
			}
		})
		if (!resource)
			return res.status(404).json({error: 'Resource not found!'})
		/**Allow the edit only if the caller is the original creator of that resource,
		 * or if the caller is a group Owner or Admin */
		if (req.membership.role !== 'ADMIN' && req.membership.role !== 'OWNER' && resource.addedBy !== UID) {
			return res.status(403).json({error: 'Regular Member can edit only their own resources'})
		}
		if (content !== undefined) {
  			if (resource.type === 'FILE') {
  			  return res.status(400).json({ error: 'Cannot edit content of a FILE resource.' })
  			}
  			if (resource.type === 'LINK' && !isHttpUrl(content)) {
  			  return res.status(400).json({ error: 'Content must be a valid http or https URL.' })
  			}
  			if (resource.type === 'NOTE' && content.length > 10000) {
  			  return res.status(400).json({ error: 'Note content cannot exceed 10,000 characters.' })
  			}
	}
		const updated = await db.resources.update({
			where: {
				id: RscID,
				groupID: GID
			},
			data: {
				title,
				category,
				description,
				content,
			}
		})
		return res.status(200).json({message: 'successfuly updated', resource: updated})
	} catch (error) {
		return handleError(res, error, 'Resource not found!')		
	}
}

export const getOneResource = async (req, res) => {
	const GID = req.params.id
	const RscID = req.params.resourceId

	try {
		const resource = await db.resources.findFirst({
			where: {
				id: RscID,
				groupID: GID
			}
		})

		if (!resource) {
			return res.status(404).json({ error: 'Resource not found!' })
		}
		const resourcesWithProfiles = await fetchProfiles(req.headers.authorization, [resource], 'addedBy')
		return res.status(200).json(resourcesWithProfiles)
	} catch (error) {
		return handleError(res, error, 'Resource not found!')
	}
}

export const deleteResource = async (req, res) => {
	const GID = req.params.id
	const UID = req.user.sub
	const RscID = req.params.resourceId

	try {
		// Check if the resource exists and belongs to this group
		const resource = await db.resources.findFirst({
			where: {
				id: RscID,
				groupID: GID
			}
		})
		if (!resource) {
			return res.status(404).json({ error: 'Resource not found!' })
		}
		// Check permissions (Same as update: Owner, Admin, or the Creator)
		if (req.membership.role !== 'ADMIN' && req.membership.role !== 'OWNER'&& resource.addedBy !== UID) {
			return res.status(403).json({ error: 'Regular Members can only delete their own resources.' })
		}
		// Delete from database
		await db.resources.delete({
			where: {
				id: RscID
			}
		})

		// delete File comming
		return res.status(200).json({ message: 'Resource deleted successfully.' })
	} catch (error) {
		return handleError(res, error, 'Resource not found!')
	}
}