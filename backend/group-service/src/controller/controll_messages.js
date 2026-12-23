import {db} from '../db.js'
import {fetchProfiles} from '../utils/utils.js'

export const getMessages = async (req, res) => {
    const GID = req.params.id
    const limit = Number(req.query.limit) ?? 30
    const before = Number(req.query.before)

    const whereCond = {groupID: GID}
    if (before !== undefined) {
        whereCond.id = {lt: before}
    }

    try {
        let hasMore = false
        let nextCursor = null
        let messages = await db.message.findMany({
            where: whereCond,
            take: limit + 1,
            orderBy: {id: 'desc'}
        })
        if (messages.length > limit) {
            hasMore = true
            messages = messages.slice(0, limit)
            nextCursor = messages.at(-1).id // last element
        }
        messages = messages.reverse()
        const messagesWithProf = await fetchProfiles(req.headers.authorization, messages, 'senderID')
        return res.status(200).json({...messagesWithProf, hasMore, nextCursor})
    } catch (error) {
        console.error(error)
        return res.status(500).json({error: 'Unexpected error, try later...'})
    }
}
