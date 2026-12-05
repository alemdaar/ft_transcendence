import { db } from "../db.js"
import AppError from "./AppError.js"

export const APP_ERROR_CODE = 'GSP123'
export const PRISMA_ERROR_CODE = 'P2025'

export const findGroupById = async (GID) => {
    const group = await db.group.findUnique({
        where: {
            id: GID
        }
    })
    if (!group)
        throw new AppError('group not found !', 404, APP_ERROR_CODE)
    return group
}

export const handleError = (response, error, message) => {
    console.error(error)
    if (error.code === PRISMA_ERROR_CODE)
        return response.status(404).json({error: message})
    if (error.code === APP_ERROR_CODE)
        return response.status(error.statusCode).json({error: error.message})
    return response.status(500).json({error: 'Unexpected error, try later...'})
}
