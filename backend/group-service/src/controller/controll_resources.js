import { db } from '../db.js'
import { unlink, access } from 'node:fs/promises'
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
		return res.status(201).json({
			message: 'resource created succesfully.',
			resource
		})
	} catch (error) {
		console.error(error)
		return res.status(500).json({ error: 'Unexpected error, try later...' })
	}
}

export const addFileResource = async (req, res) => {
	const GID = req.params.id
	const UID = req.user.sub
	const { category, title, description } = req.body

	if (!req.file) {
		return res.status(400).json({ error: 'File is required.' })
	}

	try {
		const originalName = Buffer.from(req.file.originalname, 'latin1').toString('utf8');
		const resource = await db.resources.create({
		    data: {
		  	    groupID: GID,
		  	    addedBy: UID,
		  	    type: 'FILE',
		  	    category,
		  	    title,
		  	    description: description ?? null,
		  	    content: req.file.path,
		  	    fileName: originalName,
		  	    mimeType: req.file.mimetype,
		  	    fileSize: req.file.size,
		  	}
		})

    	return res.status(201).json({
    		message: 'File resource uploaded successfully.',
			resource
    	})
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
				return res.status(400).json({ error: 'Content not accepted.' })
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

export const getFileResource = async (req, res) => {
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

		if (resource.type !== 'FILE') {
			return res.status(400).json({error: 'This resource is not a downloadable file.'})
		}
		const file_exists = await access(path.resolve(resource.content)).then(() => true).catch(() => false)
		if (!file_exists)
			return res.status(404).json({error: 'File not found!'})
		// Replace quotes and newlines with '_' so an uploaded filename cannot break the HTTP header
		const safeName = (resource.fileName || 'file').replace(/["\r\n]/g, '_')

		// Prevent browsers from MIME-sniffing (stops disguised HTML/text files from executing as scripts)
		res.setHeader('X-Content-Type-Options', 'nosniff')

		// Tell the browser the file's real MIME type (fall back to generic binary if missing)
		res.setHeader('Content-Type', resource.mimeType || 'application/octet-stream')

		// Force a direct download ('attachment') with the original human-readable filename
		//    - filename="..."  -> standard fallback
		//    - filename*=UTF-8''... -> preserves spaces, accents, and non-English characters
		res.setHeader(
		  'Content-Disposition',
		  `attachment; filename="${safeName}"; filename*=UTF-8''${encodeURIComponent(safeName)}`
		)
		return res.sendFile(path.resolve(resource.content))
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

		// delete File from disk
		if (resource.type === 'FILE') {
			await unlink(resource.content).catch(() => {})
		}
		return res.status(200).json({ message: 'Resource deleted successfully.' })
	} catch (error) {
		return handleError(res, error, 'Resource not found!')
	}
}
