import  {prisma}  from "../instanceDb.js"
import { randomUUID } from 'node:crypto';
import { fetchedData } from "../controllers/FetchB1.js";

export async function roomLogic(session) {

    const roomId = session.room_id ?? randomUUID();
		
	const uptRoom = await prisma.studySession.updateMany({
		where: {id: session.id, room_id: null},
		data: {
			room_id: roomId
		}
	})

	const findRoom = await prisma.studySession.findUnique({
		where: {id: session.id},
		select: {room_id: true}
	})
    if (!findRoom)
        return null

    return findRoom.room_id
}

export async function UserInfos(req, asker_id, helper_id, getRoomId) {

	const fetchData = await fetchedData(req, asker_id, helper_id)
	const {profiles} = fetchData
	console.log(profiles)
	const userInfo = req.user.sub === asker_id ? profiles.asker : profiles.helper;

	const params = new URLSearchParams({
		room: getRoomId
	});

	if (userInfo.id){
		params.set('name', userInfo.username)
		params.set('avatar', `${process.env.AVATAR_BASE_URL}${userInfo.avatarUrl}`);
	}
	return `${process.env.MIROTALK_BASE_URL}/join?${params}`;
}