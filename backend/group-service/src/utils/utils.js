import { db } from "../db.js"
import AppError from "./AppError.js"

export const APP_ERROR_CODE = 'GSP123'
export const PRISMA_ERROR_CODE = 'P2025'

export const isHttpUrl = (value) => {
  try {
    const url = new URL(value)
    return url.protocol === 'https:'
  } catch {
    return false
  }
}

export const handleError = (response, error, message) => {
	if (error.code === PRISMA_ERROR_CODE)
        return response.status(404).json({error: message})
	if (error.code === APP_ERROR_CODE)
        return response.status(error.statusCode).json({error: error.message})
	console.error(error)
    return response.status(500).json({error: 'Unexpected error, try later...'})
}

export const fetchProfiles = async (authHeader, items, idField = 'userID') => {
	if (items.length === 0) {
		return { ProfilesLoaded: false, data: [] }
	}

	// extract only userIds from items (members/requests/resources...)
	// and remove duplicate with new set()
	// knowing that a user can add more than one resource in a group
	// and with spread operator (...) and array operator []
	// transform the set to an array easily
	const ArrayIds = [...new Set(items.map(item => item[idField]))]
	
	try {
		const response = await fetch('http://localhost:3000/users/batch', {
			method: "POST",
			credentials: "include",
			headers: {
				"Content-Type": "application/json",
				"authorization": authHeader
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
			|| {"id": null, "username": "Unknown user", "avatarUrl": null}
			return {...item, profile: currentProfile}
		})
		return {ProfilesLoaded: true, data: itemsWithProfiles}
	} catch (error) {
		console.warn('B1 user-service unreachable:', error.cause?.code || error.message)
		return {ProfilesLoaded: false, data: items}
	}
}
