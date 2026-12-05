import { db } from "../db.js"
import AppError from "../utils/AppError.js"
import { APP_ERROR_CODE, handleError } from "../utils/utils.js"

const findGroupAndMember = async (GID, UID) => {
    const found = await db.group.findUnique({
        where: {
            id: GID
        },
        include: {
            members: {
                where: {
                    userID: UID
                }
            }
        }
    })
    if (!found)
        throw new AppError('group not found !', 404, APP_ERROR_CODE)
    const membership = found.members[0]
    const { members, ...group } = found
    if (!membership)
        throw new AppError('You are not member in this group', 403, APP_ERROR_CODE)
    return {group, membership}
}

export const requireRole = (...roles) => {
    return async (req, res, next) => {
        try {
            const UID = Number(req.user.sub)
            const GID = req.validated.params.id
            const {group, membership} = await findGroupAndMember(GID, UID)
            if (!roles.includes(membership.role))
                throw new AppError(`This action requires one of these roles: ${roles.join(', ')}`, 403, APP_ERROR_CODE)
            req.group = group
            req.membership = membership
            next()
        } catch (error) {
            handleError(res, error, 'group not found !')
        }
    }
}
