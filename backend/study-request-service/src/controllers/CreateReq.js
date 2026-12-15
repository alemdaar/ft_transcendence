import  {prisma}  from "../instanceDb.js"
import { SessionMeetup } from "../validators/request.validator.js";
import { IfindPost } from "./FindPost.js";
import { earXpSession, earnBadge } from "../services/gamification.service.js";
import { promise } from "zod";

export const studyReq = async (req, res) => {
	const {sub} = req.user
  try {
	
	const {topic, description, mode} = req.body;
	const newRequest = await prisma.studentRequest.create({
		data: {
		  asker_id: sub,
		  topic: topic,
		  description: description,
		  mode: mode,
		  campus: req.user.campus,
		  created_at: new Date(),
		  updated_at: new Date()
		}
	  });

	return res.status(201).json({succes: newRequest});
	} catch(err) {
		console.log(err)
		return res.status(500).json({error: 'An error occurred while retrieving data' })
	}
  }

export const claimRequest = async (req, res) => {
  const {id} = req.params, {sub} = req.user
	try {
		const targetReq = await IfindPost(id)
		if (!targetReq)
			return res.status(404).json({error: 'Post not found'})
		if (targetReq.status !== 'open')
			return res.status(409).json({error: 'This post is not eligible for this operation'})
		if (targetReq.asker_id === sub)
			return res.status(403).json({error: 'You are not authorized to perform this action'})

	const updatedResult = await prisma.$transaction(async (tx) => {

		const claimedReq = await tx.studentRequest.update({
			where: { id: id, status: 'open'},
			data: {
				status: targetReq.mode === 'online' ? 'claimed' : 'pending',
				helper_id: sub
			}
		})
		// FOR INSITE
		if (claimedReq.mode === 'insite'){
			const result = SessionMeetup.safeParse(req.body)
			if (!result.success)
				throw new Error('INVALID_INPUT')
			const { specificSpot, meetTime } = result.data;
			const meetup = await tx.sessionMeetup.create({
				data: {
				request_id: id,
				specificSpot: specificSpot,
				meetTime: new Date(`1970-01-01T${meetTime}:00Z`),
				created_at: new Date()
				}
			})
			return {claimedReq, meetup};
		}
	// For online
	return claimedReq
})
	return res.status(200).json({succes: "post are claimed succesfuly"})

} catch (err) {
	if (err.code === "P2025") // this when the update throw not found bcs of status
		return res.status(409).json({error: "Post has changed or is no longer available. Please refresh and try again."})
	if (err.message === 'INVALID_INPUT')
		return res.status(400).json({error: 'specific spot and meetTime required for insite claims'})
	console.log(err)
   	return res.status(500).json({error: 'An error occurred while retrieving data'})
}

}

export const CancelUnclaim = async (req, res) => {
	const {id} = req.params, {sub} = req.user
	try {
		const findPost = await IfindPost(id)
		if (!findPost)	
			return res.status(404).json({error: 'Post not found'})
		if (!['pending', 'claimed'].includes(findPost.status))
			return res.status(409).json({error: 'This post is not eligible for this operation'})
		if (findPost.asker_id !== sub && findPost.helper_id !== sub)
			return res.status(403).json({error: 'You are not authorized to perform this action'})
		if (findPost.status === 'pending' && findPost.helper_id === sub)
			return res.status(403).json({error: 'Helper cannot cancel a proposed request'})
		const updateRes = await prisma.$transaction(async (tx) => {
			const uptPost = await tx.studentRequest.update({
				where: {
					id: id,
					OR: [
					{
						status: 'pending',
						asker_id: sub
					},
					{
						status: 'claimed',
						OR: [
							{ asker_id: sub },
							{ helper_id: sub }
						]
					}
				]},
				data: {
					status: 'open',
					helper_id: null,
				}
			});
			
			await tx.sessionMeetup.deleteMany({
				where: {
					request_id: id
				}
			})
			await tx.sessionMessage.deleteMany({
				where: {
					request_id: id
				}
			})
			return uptPost
		})
		return res.status(200).json({succes: updateRes})
	} catch (error) {
		if (error.code === "P2025") // the throw can occur only for update OR 
			return res.status(409).json({error: "Post has changed or is no longer available. Please refresh and try again."})
		console.log(error)
		return res.status(500).json({error: 'An error occurred while retrieving data'})
	}
}

export const PostCompleted = async (req, res) => {
	const {id} = req.params, {sub} = req.user
	try {
		const claimedPost = await IfindPost(id)
		if (!claimedPost)
			return res.status(404).json({error: 'Post not found'})
		if (claimedPost.status !== 'claimed')
			return res.status(409).json({error: 'This post is not eligible for this operation'})
		if (claimedPost.asker_id !== sub)
			return res.status(403).json({error: 'You are not authorized to perform this action'})
		
		const done = await prisma.$transaction(async (tx) => {
			const postComplete = await tx.studentRequest.update({
				where: {
					id: id,
					status: 'claimed'
				},
				data:{
					status: 'completed'
				}
			})

			// 2. Advisory lock per helper
			// kat locki 3la l identifier li 3tinaha helperId, w kathebes chi trans men nefs identifier hta tsali li gbl menha
			await tx.$queryRaw`
				SELECT pg_advisory_xact_lock(
					${postComplete.helper_id}::bigint
				)::text
			`;
			await earXpSession(tx, id, postComplete.helper_id)
			await earnBadge(tx, postComplete.helper_id)
			
			return postComplete;
		});
		return res.status(200).json({succes: done})
	} catch (error) {
		if (error.code === "P2025")
        	return res.status(409).json({error: "Post has changed or is no longer available. Please refresh and try again."})
		console.log(error)
		return res.status(500).json({error: 'An error occurred while retrieving data'})
	}
}

export const sendMessage = async (req, res) => {
	const {id} = req.params, {sub} = req.user
	try {
		const targetPost = await IfindPost(id)
		if (!targetPost)
			return res.status(404).json({error: 'Post not found'})
		if (targetPost.status !== 'claimed' || targetPost.mode !== 'online')
			return res.status(409).json({error: 'This post is not eligible for this operation'})
		if (targetPost.asker_id !== sub && targetPost.helper_id !== sub)
			return res.status(403).json({error: 'You are not authorized to perform this action'})
		
		const {msg} = req.body;

		const createMsgTable = await prisma.sessionMessage.create({
			data:{
				request_id: id,
				sender_id: sub,
				text: msg,
				created_at: new Date()
			}
		})
		return res.status(200).json({succes: createMsgTable})
		} catch (error) {
			if (error.code === "P2025")
        		return res.status(404).json({error: "Post not found"})
			console.log(error)
			return res.status(500).json({error: 'An error occurred while retrieving data'})
	}
}

export const acceptInsite = async (req, res) => {
	const {id} = req.params, {sub} = req.user
	try {
		const findPost = await prisma.studentRequest.findUnique({
			where: {
				id: id
			},
			include: {
				meetup: true
			}
		})
		if (!findPost)
			return res.status(404).json({error: 'Post not found'})
		if (!findPost.meetup)
			return res.status(400).json({error: 'This post has no associated meetup'})
		if (findPost.status !== 'pending' || findPost.mode !== 'insite')
			return res.status(409).json({error: 'This post is not eligible for this operation'})
		if (findPost.asker_id !== sub)
			return res.status(403).json({error: 'You are not authorized to perform this action'})

		const uptPost = await prisma.studentRequest.update({
			where: {
				id: id,
			},
			data: {
				status: 'claimed'
			}
		})
		return res.status(200).json({succes: uptPost})
	} catch (error) {
		if (error.code === "P2025")
        	return res.status(404).json({error: "Post not found"})
		console.log(error)
		return res.status(500).json({error: 'An error occurred while retrieving data'})
	}
}

export const onTheWay = async (req, res) => {
	const {id} = req.params, {sub} = req.user
	/*maybe create an object that contain the status: true or false, and status value*/
	try {
		const findPost = await prisma.studentRequest.findUnique({
			where: {
				id: id
			},
			include: {
				meetup: true
			}
		})
		if (!findPost)
            return res.status(404).json({error: "Post not found"})
		if (!findPost.meetup)
			return res.status(400).json({error: 'This post has no associated meetup'})
		if (findPost.asker_id !== sub && findPost.helper_id !== sub)
			return res.status(403).json({error: 'You are not authorized to perform this action'})
		if (findPost.status !== 'claimed' || findPost.mode !== 'insite')
			return res.status(409).json({error: 'This post is not eligible for this operation'})
		const whichUser = findPost.helper_id === sub ? {helper_on_way: true} : {asker_on_way: true}
		const uptMeetup = await prisma.sessionMeetup.update({
			where: {
				request_id: id
			},
			data: whichUser
		})
		return res.status(200).json({succes: uptMeetup})
	} catch (error) {
		if (error.code === "P2025")
        	return res.status(404).json({error: "Post not found"})
		console.log(error)
		return res.status(500).json({error: 'An error occurred while retrieving data'})
	}
}

export const arrived = async (req, res) => {
	const {id} = req.params, {sub} = req.user
	/*maybe create an object that contain the status: true or false, and status value*/
	try {
		const findPost = await prisma.studentRequest.findUnique({
			where: {
				id: id
			},
			include: {
				meetup: true
			}
		})
		if (!findPost)
            return res.status(404).json({error: "Post not found"})
		if (!findPost.meetup)
			return res.status(400).json({error: 'This post has no associated meetup'})
		if (findPost.asker_id !== sub && findPost.helper_id !== sub 
			|| (sub === findPost.asker_id && !findPost.meetup.asker_on_way) 
			|| (sub === findPost.helper_id && !findPost.meetup.helper_on_way))
			return res.status(403).json({error: 'You are not authorized to perform this action'})
		if (findPost.status !== 'claimed' || findPost.mode !== 'insite')
			return res.status(409).json({error: 'This post is not eligible for this operation'})
		const whichUser = findPost.helper_id === sub ? {helper_arrived: true} : {asker_arrived: true}
		const uptMeetup = await prisma.sessionMeetup.update({
			where: {
				request_id: id
			},
			data: whichUser
		})
		return res.status(200).json({succes: uptMeetup})
	} catch (error) {
		if (error.code === "P2025")
        	return res.status(404).json({error: "Post not found"})
		console.log(error)
		return res.status(500).json({error: 'An error occurred while retrieving data'})
	}
}
