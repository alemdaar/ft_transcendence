import {db} from '../db.js'
import AppError from '../utils/AppError.js'
import { APP_ERROR_CODE, handleError } from '../utils/utils.js'

export const changeMembersRole = async (req, res) => {
    const GID = req.validated.params.id
    const memberID = req.validated.params.memberId
    const role = req.body.role

    try {
        const member = await db.member.findFirst({
            where: {
                id: memberID,
                groupID: GID
            }
        })
        if (!member) {
            return res.status(404).json({error: 'Member not found in this group.'})
        }
        if (member.role === 'OWNER') {
            return res.status(400).json({error: 'Owner cannot change their own role.'})
        }
        if (member.role === role)
            return res.status(409).json({error: `User is already ${role.toLowerCase()}`})
        await db.$transaction(async (tx) => {
            const [target] = await tx.$queryRaw`SELECT * FROM "Group" WHERE id = ${GID} FOR UPDATE`
            if (!target)
                throw new AppError(`Group not found !`, 404, APP_ERROR_CODE)
            if (role === 'ADMIN') {
                const adminCount = await tx.member.count({
                    where: {
                        groupID: GID,
                        role: 'ADMIN'
                    }
                })
                const ADMIN_MAX = target.type === 'team' ? 1 : 3
                const msg = `Maximum number of admins reached for this group.`
                if (adminCount >= ADMIN_MAX)
                    throw new AppError(msg, 409, APP_ERROR_CODE)
            }
            await tx.member.update({
                where: {
                    id: memberID
                },
                data: {
                    role: role
                }
            })
        })
        return res.status(200).json({message: `User is now ${role}`})
    } catch (error) {
        return handleError(res, error, 'Member not found')
    }
}
