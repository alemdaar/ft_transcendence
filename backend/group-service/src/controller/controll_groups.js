import { db } from '../db.js'
import { handleError } from '../utils/utils.js'
import path from 'node:path'
import {unlink} from 'node:fs/promises'

export const createGroup = async (req, res)=>{
    const {name, type, description, memberLimit} = req.body
    const UID = req.user.sub
    const userCampus = req.user.campus

    try {
        const group = await db.group.create({
            data:
            {
                name: name,
                type: type,
                description: description,
                campus: userCampus,
                memberLimit: memberLimit,
                ownerID: UID,
                members: {
                    create: {
                        userID: UID,
                        role: "OWNER"
                    }
                }
            },
            omit: {
                ownerID: true
            }
        })
        res.status(201).json({message: `Groupe created`, group})
    } catch (error) {
        console.error(error)
        res.status(500).json({error: 'Unexpected error, try later...'})
    }
}

export const updateGroup = async (req, res) => {
    const GID = req.params.id
    if (req.group.type === 'team')
        return res.status(400).json({error: 'can not update team group.'})
    try {
        const updatedGr = await db.group.update({
            where: {
                id: GID
            },
            data: {
                name: req.body.name,
                description: req.body.description
            },
            omit: {
                ownerID: true
            }
        })
        return res.status(200).json({ message: 'Group updated successfully.', group: updatedGr})
    } catch (error) {
        return handleError(res, error, 'group not found !')
    }
}

function FilterAndSearch(type, campus, search) {

    let typeConditions
    if (type === 'team') {
        typeConditions = { type: 'team', campus }
    }
    else if (type === 'general') {
        typeConditions = { type: 'general' }
    }
    else {
        typeConditions = {
            OR: [
                { type: 'general' },
                { type: 'team', campus }
            ]
        }
    }

    if (!search) {
        return typeConditions
    }
    return {
        AND: [
            typeConditions,
            {
                name: {
                    contains: search,
                    mode: 'insensitive'
                }
            }
        ]
    }
}

const pagination = (page) => {
    const pageNumber = page || 1
    const LIMIT = 6
    const skiprecord = (pageNumber - 1) * LIMIT
    return {LIMIT, skiprecord, pageNumber}
}

const buildPaginationObj = (page, totalGroups) => {
    const totalPages = Math.ceil(totalGroups / page.LIMIT)
    return {
        "currentPage": page.pageNumber,
        "limit": page.LIMIT,
        "totalGroups": totalGroups,
        "totalPages": totalPages,
        "hasPrevPage": page.pageNumber > 1 ? true : false,
        "hasNextPage": page.pageNumber < totalPages ? true : false
    }
}

const PaginateGroups = async (conditions, page) => {
    const [groups, totalGroups] = await Promise.all([
        db.group.findMany({
            where: conditions,
            omit: {ownerID: true},
            include: {_count: {select: {members: true}}},
            take: page.LIMIT,
            skip: page.skiprecord,
            orderBy: {createdAt: 'desc'}
        }),
        db.group.count({
            where: conditions
        })
    ])
    const paginationInfo = buildPaginationObj(page, totalGroups)
    return {
        data: groups,
        pagination: paginationInfo
    }
}

export const getGroups = async (req, res) => {

    const UID = req.user.sub
    const page = pagination(req.query.page)
    if (page.error)
        return res.status(400).json(page);

    const scope = req.query.scope
    try {
        if (scope === 'mine' || scope === 'pending') {
            const GroupCondition = scope === 'mine' ? {members : {some: { userID: UID }}} 
                                                    : {joinTeams : {some: { userID: UID}}}
            const result = await PaginateGroups(GroupCondition, page)
            return res.status(200).json(result)
        }
        if (scope === 'discover') {
            if (req.query.type !== undefined 
            && req.query.type !== 'team' 
            && req.query.type !== 'general') {
                return res.status(400).json({error: 'type must be team or general'})
            }
            const {type, search, sort} = req.query
            // retrieve all groups based on type and search queries
            const GroupCondition = {
                AND: [
                    {members: {none: {userID: req.user.sub}}},
                    {joinTeams: {none: {userID: req.user.sub}}},
                    FilterAndSearch(type, req.user.campus, search)
                ]
            }
            const result = await PaginateGroups(GroupCondition, page)

            return res.status(200).json(result)
        }
        return res.status(400).json({ error: 'scope must be "mine" or "discover"' })
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Failed to fetch groups' });
    }
    
}

export const getOneGroup = async (req, res) => {
    const userCampus = req.user.campus
    const group = req.group
    try {
        if (group.type === 'team' && group.campus !== userCampus) {
            return res.status(403).json({error: `You cannot view Team groups from a different campus`})
        }
        return res.status(200).json(group)
    } catch (error) {
        console.error(error)
        return res.status(500).json({error: 'Unexpected error, try later...'})
    }
}

export const deleteGroup = async (req, res) => {

    const GID = req.params.id

    try {
        const files_path = await db.resources.findMany({
            where: {
                groupID: GID,
                type: 'FILE'
            },
            select: {
                content: true
            }
        })

        const deletedGroup = await db.group.delete({
            where: {
                id: GID
            },
            omit: {
                ownerID: true
            }
        })
        if (files_path.length > 0) {
            await Promise.all(
                files_path.map(
                    f => f.content
                    ? unlink(path.resolve(f.content)).catch(()=>{})
                    : Promise.resolve()
                )
            )
        }
        return res.status(200).json({message: 'group deleted', deletedGroup})
    } catch (error) {
        return handleError(res, error, 'group not found !')
    }
}

// ADDITIONAL WORK
// in team groups, distiguish between side or cursus projects
// max member for general group