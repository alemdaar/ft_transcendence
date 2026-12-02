import { is, ms } from 'zod/locales'
import {db} from '../db.js'
import AppError from '../utils/AppError.js'
import { uint32 } from 'zod'
import { APP_ERROR_CODE, handleError, fetchProfiles } from '../utils/utils.js'

export const joinTeamGroup = async (req, res) => {
	const GID = req.validated.params.id;
	const UID = Number(req.user.sub);
	const UserCampus = req.user.campus;

	try {
		const [group, existingMember, pendingRequest] = await Promise.all([
			db.group.findUnique({
				where: { id: GID },
				include: { _count: { select: { members: true } } }
			}),
			db.member.findFirst({ where: { groupID: GID, userID: UID } }),
			db.join_team.findFirst({ where: { groupID: GID, userID: UID, status: 'PENDING' } })
		])

		if (!group) {
			return res.status(404).json({ error: 'Group not found !' })
		}
		if (group.type === 'general') {
			
			return res.status(400).json({ error: 'Group type must be team !' })
		}
		if (group.campus !== UserCampus) {
			return res.status(403).json({ error: 'You can only request to join team groups from your own campus.' })
		}
		if (group._count.members >= group.memberLimit) {
			return res.status(409).json({ error: 'The group has reached its member limit.' })
		}
		if (existingMember) {
			return res.status(409).json({ error: 'You are already a member in this group.' })
		}
		if (pendingRequest) {
			return res.status(409).json({ error: 'You already have a PENDING request to join this group.' })
		}

		await db.join_team.create({
			data: {
				groupID: GID,
				userID: UID,
				status: 'PENDING'
			}
		})
		return res.status(201).json({ message: "Join request sent successfully. Waiting for owner approval." })
	} catch (error) {
		console.error(error)
		return res.status(500).json({ error: 'Unexpected error, try later...' })
	}
}

export const getPendingRequest = async (req, res) => {
	const UID = Number(req.user.sub)
	const GID = req.validated.params.id
	const group = req.group

	try {
		const joinTeams = await db.join_team.findMany({
			where: {
				groupID: GID,
				status: 'PENDING'
			},
			select: {
				id: true,
				groupID: true,
				userID: true,
				requestedAt: true
			},
			orderBy: {id: 'asc'}
		})
		if (group.type !== 'team') {
			return res.status(400).json({ error: 'Group type must be team !' })
		}
		const PendingWithProfiles = await fetchProfiles(joinTeams)
		return res.status(200).json(PendingWithProfiles)
	} catch (error) {
		console.error(error)
		return res.status(500).json({error: 'Unexpected error, try later...'})
	}
}

export const approveTeamJoin = async (req, res) => {
	const GID = req.validated.params.id
	const UID = Number(req.user.sub)
	const requestId = req.validated.params.requestId

	try {
		await db.$transaction(async (tx) => {
			const [group] = await tx.$queryRaw`
				SELECT *
				FROM "Group"
				WHERE id = ${GID}
				FOR UPDATE
			`
			const groupMemberCount = await tx.member.count({
				where: {
					groupID: GID
				}
			})
			if (!group)
				throw new AppError('group not found !', 404, APP_ERROR_CODE)
			if (group.type !== 'team')
				throw new AppError('operation requires "team" group', 403, APP_ERROR_CODE)
			if (groupMemberCount >= group.memberLimit) {
				const msg = 'Cannot approve request. The group has reached its member limit.'
				throw new AppError(msg ,409, APP_ERROR_CODE)
			}
			const request = await tx.join_team.delete({
				where: {
					id: requestId,
					groupID: GID,
					status: 'PENDING'
				}
			})

			await tx.member.create({
				data: {
					groupID: GID,
					userID: request.userID,
					role: 'MEMBER'
				}
			})
		})
		
		return res.status(201).json({message: 'Join request approved successfully. User is now a member.'})
		
	} catch (error) {
		const msg = 'Join-request not found or has already been processed.'
		return handleError(res, error, msg)
	}
}

export const rejectTeamJoin = async (req, res) => {
	const GID = req.validated.params.id
	const UID = Number(req.user.sub)
	const requestId = req.validated.params.requestId
	const group = req.group

	if (group.type !== 'team') {
		return res.status(403).json({error: 'operation requires "team" group'})
	}

	try {
		const result = await db.join_team.delete({
			where: {
				id: requestId,
				groupID: GID,
				status: 'PENDING'
			}
		})
		res.status(200).json({message: 'Join request rejected successfully.'})
	} catch (error) {
		const msg = 'Join-request not found or has already been processed.'
		handleError(res, error, msg)
	}
}
