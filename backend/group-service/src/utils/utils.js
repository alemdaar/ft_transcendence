import { db } from "../db.js"
import AppError from "./AppError.js"

export const APP_ERROR_CODE = 'GSP123'
export const PRISMA_ERROR_CODE = 'P2025'

export const handleError = (response, error, message) => {
    console.error(error)
    if (error.code === PRISMA_ERROR_CODE)
        return response.status(404).json({error: message})
    if (error.code === APP_ERROR_CODE)
        return response.status(error.statusCode).json({error: error.message})
    return response.status(500).json({error: 'Unexpected error, try later...'})
}

export const fetchProfiles = async (items, idField = 'userID') => {
	if (items.length === 0) {
		return { ProfilesLoaded: null, data: [] }
	}

	const ArrayIds = [...new Set(items.map(item => item[idField]))]
	try {
		const response = await fetch('http://localhost:3000/users/batch', {
			method: "POST",
			credentials: "include",
			headers: {
			  "Content-Type": "application/json"
			},
			body: JSON.stringify({"ids": ArrayIds})
		})
		if (!response.ok) {
			throw new Error("response not OK")
		}
		const profiles = await response.json()
		if (profiles?.length === 0) {
			throw new Error("No Profile found")
		}
		const itemsWithProfiles = items.map((item) => {
			const currentProfile = profiles.find(pr => pr.id === item[idField]) 
			|| {"id": `${item[idField]}`, "username": "Unknown user", "avatarUrl": null}
			return {...item, profile: currentProfile}
		})
		return {ProfilesLoaded: true, data: itemsWithProfiles}
	} catch (error) {
		console.error(error)
		return {ProfilesLoaded: false, data: items}
	}
}
