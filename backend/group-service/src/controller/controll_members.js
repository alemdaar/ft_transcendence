import {db} from '../db.js'
import AppError from '../utils/AppError.js'
import { APP_ERROR_CODE, handleError, fetchProfiles } from '../utils/utils.js'

export const joinGeneralGroup = async (req, res) => {

    const UID = Number(req.user.sub)
    const GID = req.validated.params.id

    try {
        const group = await db.group.findUnique({
            where: {
                id: GID
            },
            include: {
                members: true
            }
        })
        // check if the group exists
        if (!group) {
            return res.status(404).json({error: `Group not found !`})
        }

        // check if the group not a team group
        if (group.type === 'team') {
            return res.status(400).json({error: `Group type must be general !`})
        }

        // check if the user is not member in the group
        if (group.members.some((member) => member.userID === UID)) {
            return res.status(409).json({error: 'User is already a member'})
        }

        // add the user as member in the group
        await db.member.create({
            data: {
                groupID: GID,
                userID: UID,
                role: 'MEMBER',
            }
        })
        res.status(201).json({message: "Successfully joined the group."})
    } catch (error) {
        console.log(error)
        res.status(500).json({error: 'Unexpected error, try later...'})
    }
}

export const getGroupMembers = async (req, res) => {
    const GID = req.validated.params.id

    try {
        const members = await db.member.findMany({
            where: {
                groupID: GID
            },
            select: {
                id: true,
                userID: true,
                role: true,
                joinedAt: true
            },
            orderBy: {id: 'asc'}
        })
        const MembersWithProfiles = await fetchProfiles(members)
        return res.status(200).json(MembersWithProfiles)
    } catch (error) {
        console.error(error)
        return res.status(500).json({error: 'Unexpected error, try later...'})
    }
}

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

export const deleteMember = async (req, res) => {
    const UID = Number(req.user.sub)
    const GID = req.validated.params.id
    const caller = req.membership
    const memberId = req.validated.params.memberId

    try {
        const targetMember = await db.member.findFirst({
            where: {
                id: memberId,
                groupID: GID
            }
        })
        if (!targetMember)
            throw new AppError('Member not found in this group.', 404, APP_ERROR_CODE)
        if (caller.role === 'OWNER' && targetMember.role === 'OWNER')
            throw new AppError('Owner cannot leave the group.', 400, APP_ERROR_CODE)
        if (caller.role === 'ADMIN' && UID !== targetMember.userID && (targetMember.role === 'ADMIN' || targetMember.role === 'OWNER')) {
            console.log('UID:', UID, 'targetMember.userID:', targetMember.userID)
            throw new AppError('Admins cannot remove the owner or fellow admins.', 403, APP_ERROR_CODE)
        }
        if (caller.role === 'MEMBER' && UID !== targetMember.userID)
            throw new AppError('Regular members cannot remove other members.', 403, APP_ERROR_CODE)

        await db.member.delete({
            where: {
                id: memberId
            }
        })
        return res.status(200).json({message: 'Member removed successfully.'})
    } catch (error) {
        return handleError(res, error, 'member not found !')
    }
}