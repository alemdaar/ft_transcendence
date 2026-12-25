import  {prisma}  from "../instanceDb.js"
import { SessionMeetup } from "../validators/request.validator.js";
import { IfindPost, IfindSession } from "./FindPost.js";
import { earXpSession, earnBadge } from "../services/gamification.service.js";
import { roomLogic } from "../services/mirotalk.service.js";
import { fetchedData } from "./FetchB1.js";
import { UserInfos } from "../services/mirotalk.service.js";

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
			}
		})
		const session = await tx.studySession.create({
			data: {
				request_id: id,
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
				session_id: session.id,
				specificSpot,
				meetTime: new Date(`1970-01-01T${meetTime}:00Z`),
				created_at: new Date()
				}
			})
		}
		// for both
		return session.id
})
	return res.status(200).json({succes: "post are claimed succesfuly", session_id: updatedResult})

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
		const session = await IfindSession(id)
		if (!session)	
			return res.status(404).json({error: 'Post not found'})

		const {request, helper_id, request_id} = session
        const {asker_id, status} = request

        if (asker_id !== sub && helper_id !== sub)
            return res.status(403).json({error: 'You are not authorized to perform this action'})

        if (!['pending', 'claimed'].includes(status))
            return res.status(409).json({error: 'This post is not eligible for this operation'})

        if (status === 'pending' && helper_id === sub)
            return res.status(403).json({error: 'Helper cannot cancel a proposed request'})

		const updateRes = await prisma.$transaction(async (tx) => {
			const uptPost = await tx.studentRequest.update({
                where: {
                    id: request_id,
                    status: status
                },
                data: {
                    status: 'open'
                }
            })
			
			await tx.studySession.delete({
                where: {
                    id: id,
                    request_id: request_id
                }
            })
			return uptPost
		})
		return res.status(200).json({succes: updateRes})
	} catch (error) {
		console.log(error)
		if (error.code === "P2025") // Can occur on update or delete
			return res.status(409).json({error: "Post has changed or is no longer available. Please refresh and try again."})
		return res.status(500).json({error: 'An error occurred while retrieving data'})
	}
}

export const PostCompleted = async (req, res) => {
	const {id} = req.params, {sub} = req.user
	try {
		const session = await IfindSession(id)

        if (!session)
            return res.status(404).json({error: 'Session not found'})

        const {request, helper_id, request_id} = session
        const {asker_id, status} = request

        if (asker_id !== sub)
            return res.status(403).json({error: 'You are not authorized to perform this action'})

        if (status !== 'claimed')
            return res.status(409).json({error: 'This post is not eligible for this operation'})

		const done = await prisma.$transaction(async (tx) => {
			const postComplete = await tx.studentRequest.update({
				where: {
					id: request_id,
					status: 'claimed',
					asker_id: sub,
					session: {
						is: { id }
					}
				},
				data:{
					status: 'completed'
				}
			})

			// 2. Advisory lock per helper
			// kat locki 3la l identifier li 3tinaha helperId, w kathebes chi trans men nefs identifier hta tsali li gbl menha
			await tx.$queryRaw`
				SELECT pg_advisory_xact_lock(
					${helper_id}::bigint
				)::text
			`;
			await earXpSession(tx, request_id, helper_id)
			await earnBadge(tx, helper_id)
			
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
		const session = await IfindSession(id)

        if (!session)
            return res.status(404).json({error: 'Session not found'})

        const {request, helper_id} = session
        const {asker_id, status, mode} = request

        if (asker_id !== sub && helper_id !== sub)
            return res.status(403).json({error: 'You are not authorized to perform this action'})
        if (status !== 'claimed' || mode !== 'online')
            return res.status(409).json({error: 'This post is not eligible for this operation'})

		const {msg} = req.body;

		const createMsgTable = await prisma.$transaction(async (tx) => {

			await tx.studentRequest.update({
				where: {
					id: session.request_id,
					status: 'claimed',
					mode: 'online'
				},
				data: {
					status: 'claimed'
				}
			})

			const message = await tx.sessionMessage.create({
				data: {
					session_id: id,
					sender_id: sub,
					text: msg
				}
			})

			return message
		})
		return res.status(200).json({succes: createMsgTable})
		} catch (error) {
			console.log(error)
			// P2003 = Foreign key constraint failed.
			if (error.code === 'P2003' || error.code === 'P2025')
    			return res.status(409).json({error: 'Session is no longer available'})
			return res.status(500).json({error: 'An error occurred while retrieving data'})
	}
}

export const acceptInsite = async (req, res) => {
    const {id} = req.params, {sub} = req.user

    try {
        const session = await prisma.studySession.findUnique({
            where: { id },
            include: {
                request: true,
                meetup: true
            }
        })

        if (!session)
            return res.status(404).json({error: 'Session not found'})

        const {request, meetup, request_id} = session
        const {asker_id, status, mode} = request

        if (asker_id !== sub)
            return res.status(403).json({
                error: 'You are not authorized to perform this action'
            })

        if (status !== 'pending' || mode !== 'insite')
            return res.status(409).json({
                error: 'This post is not eligible for this operation'
            })

        if (!meetup)
            return res.status(400).json({
                error: 'This post has no associated meetup'
            })

        const uptPost = await prisma.$transaction(async (tx) => {

            const updated = await tx.studentRequest.update({
                where: {
                    id: request_id,
                    status: 'pending',
                    asker_id: sub
                },
                data: {
                    status: 'claimed'
                }
            })

            await tx.studySession.findUniqueOrThrow({
                where: {
                    id,
                    request_id
                }
            })

            return updated
        })

        return res.status(200).json({succes: uptPost})

    } catch (error) {
        if (error.code === "P2025")
            return res.status(409).json({
                error: "Session has changed or is no longer available."
            })

        console.log(error)
        return res.status(500).json({
            error: 'An error occurred while retrieving data'
        })
    }
}

export const onTheWay = async (req, res) => {
	const {id} = req.params, {sub} = req.user
	/*maybe create an object that contain the status: true or false, and status value*/
	try {
		const session = await prisma.studySession.findUnique({
            where: { id },
            include: {
                request: true,
                meetup: true
            }
        })

		if (!session)
            return res.status(404).json({error: 'Session not found'})

        const {request, helper_id, meetup} = session
        const {asker_id, status, mode} = request

        if (asker_id !== sub && helper_id !== sub)
            return res.status(403).json({error: 'You are not authorized to perform this action'})
        if (status !== 'claimed' || mode !== 'insite')
            return res.status(409).json({error: 'This post is not eligible for this operation'})
        if (!meetup)
            return res.status(400).json({error: 'This post has no associated meetup'})

		const whichUser = helper_id === sub ? {helper_on_way: true} : {asker_on_way: true}
		const uptMeetup = await prisma.sessionMeetup.update({
			where: {
			session_id: id,
			session: {
				request: {
            		status: 'claimed'
					}
				}
			},
			data: whichUser
		})
		return res.status(200).json({succes: uptMeetup})
	} catch (error) {
		console.log(error)
		if (error.code === "P2025")
        	return res.status(409).json({error: "Session has changed or is no longer available"})
		return res.status(500).json({error: 'An error occurred while retrieving data'})
	}
}

export const arrived = async (req, res) => {
	const {id} = req.params, {sub} = req.user
	/*maybe create an object that contain the status: true or false, and status value*/
	try {
		const session = await prisma.studySession.findUnique({
            where: { id },
            include: {
                request: true,
                meetup: true
            }
        })

        if (!session)
            return res.status(404).json({error: 'Session not found'})

        const {request, helper_id, meetup} = session
        const {asker_id, status, mode} = request

        if (asker_id !== sub && helper_id !== sub)
            return res.status(403).json({error: 'You are not authorized to perform this action'})
        if (status !== 'claimed' || mode !== 'insite')
            return res.status(409).json({error: 'This post is not eligible for this operation'})
        if (!meetup)
            return res.status(400).json({error: 'This post has no associated meetup'})
        if ((sub === asker_id && !meetup.asker_on_way) ||
            (sub === helper_id && !meetup.helper_on_way))
            return res.status(403).json({error: 'You must be on the way before arriving'})

		const whichUser = helper_id === sub ? {helper_arrived: true} : {asker_arrived: true}
		const uptMeetup = await prisma.sessionMeetup.update({
            where: {
                session_id: id,
                session: {
                    request: {
                        status: 'claimed'
                    }
                }
            },
            data: whichUser
        })
		return res.status(200).json({succes: uptMeetup})
	} catch (error) {
		if (error.code === "P2025")
        	return res.status(409).json({error: "Session has changed or is no longer available"})
		console.log(error)
		return res.status(500).json({error: 'An error occurred while retrieving data'})
	}
}

export const joinRoom = async (req, res) => {

	const {id} = req.params, {sub} = req.user

	try {
		const session = await IfindSession(id)

		if (!session)
			return res.status(404).json({error: 'Session not found'})

		const {request, helper_id} = session
		const {status, mode, asker_id} = request

		if (helper_id !== sub && asker_id !== sub)
			return res.status(403).json({error: 'You are not authorized to perform this action'})

		if (status !== 'claimed' || mode !== 'online')
			return res.status(409).json({error: 'This post is not eligible for this operation'})

		const getRoomId = await roomLogic(session)
		if (!getRoomId)
    		return res.status(404).json({ error: 'Session not found' });

		const meetingUrl = await UserInfos(req, asker_id, helper_id, getRoomId)

		console.log(meetingUrl)
		return res.status(200).json({succes: meetingUrl})
	} catch (error) {
		console.log(error)
		
		return res.status(500).json({error: 'An error occurred while retrieving data'})
	}
}