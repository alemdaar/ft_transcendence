import { db } from '../db.js'
import {fetchProfiles} from '../utils/utils.js'

export const addResource = async (req, res) => {
    const GID = req.params.id
    const UID = Number(req.user.sub)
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

    const resourcesWithProfiles = await fetchProfiles(items, 'addedBy')
    return res.status(200).json(resourcesWithProfiles)
  } catch (error) {
    console.error(error)
    return res.status(500).json({ error: 'Unexpected error, try later...' })
  }
}
