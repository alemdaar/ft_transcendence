import  {prisma}  from "../instanceDb.js"
import { fetchedData } from "./FetchB1.js";
import { IfindPost } from "./FindPost.js";
import { getTotalXP, calculateStats, getUserBadges, getLeaderBoard, fetchUsers } from "../services/gamification.service.js";
import { promise, success } from "zod";

export const testServer = async (req, res) => {
    console.log('Hi from study server')
    // const fetchedDt = await fetchedData(req, res)
    res.status(200).json({succes: 'Hi from study server'})
}

export const getAllRequests = async (req, res) => {
// can throw errors if the database is unavailable or the query fails.
const {sub} = req.user
  try {

    const allPost = await prisma.studentRequest.findMany({
      where : {status: 'open', asker_id: {not: sub}},
      select: {id: true, topic: true, description: true, mode: true, campus: true, status: true}
    });

    if (!allPost.length)
      return res.status(200).json({succes: "No Posts Created Yet"});
    return res.status(200).json({succes: allPost});
  } catch (err) {
      console.log(err)
    res.status(500).json({ error: 'An error occurred while retrieving data'})
  }
}

export const viewPost = async (req, res) => {
  // can throw errors if the database is unavailable or the query fails.
  const {id} = req.params
  try {
    const oneRequest = await IfindPost(id)
    if (!oneRequest)
      return res.status(404).json({error: 'Post not found'})
    res.status(200).json({succes: oneRequest})
  } catch(err) {
    res.status(500).json({ error: 'An error occurred while retrieving data'})
  }
}
// posts that i created
export const mine = async (req, res) => {
  const {sub} = req.user
  try {
    const minePosts = await prisma.studentRequest.findMany({
      where: {
        asker_id: sub
      }
    })
    if (!minePosts.length)
        return res.status(200).json({success: 'No requests Posted From You!'})
    return res.status(200).json({succes: minePosts})
  } catch (error) {
    return res.status(500).json({error: "An error occurred while retrieving data"})
  }
}

export const Iclaimed = async (req, res) => {
  const {sub} = req.user
  try {
    const claimed = await prisma.studentRequest.findMany({
      where: {
        helper_id: sub,
        status: {
          in: ['claimed', 'pending']} // maybe change this later
      }
    })
    if (!claimed.length)
        return res.status(200).json({succes: 'No Post are Claimed From You!'})
    return res.status(200).json({succes: claimed})
  } catch (error) {
    console.log(error)
    return res.status(500).json({error: "An error occurred while retrieving data"})
  }
}

export const GetSessionId = async (req, res) => {
  const {id} = req.params, {sub} = req.user
  try {
    const studyInfo = await prisma.studentRequest.findUnique({
      where: {
        id: id,
        // asker_id: sub, // both should acces to the data !!?
      },
      include: {
        meetup: true
      }
    })
    if (!studyInfo || (!studyInfo.meetup && studyInfo.mode === 'insite'))
      return res.status(404).json({error: "Post not found"})
    if (studyInfo.status !== 'pending' && studyInfo.status !== 'claimed')
			return res.status(409).json({error: 'This post is not eligible for this operation'})
    if (studyInfo.asker_id !== sub && studyInfo.helper_id !== sub)
			return res.status(403).json({error: 'You are not authorized to perform this action'})
    const {asker_id, helper_id} = studyInfo
	  const fetchedDt = await fetchedData(req, asker_id, helper_id)

    return res.status(200).json({succes: studyInfo, ...fetchedDt})
  } catch (err) {
    console.log(err)
    return res.status(500).json({error: "An error occurred while retrieving data"})
  }
}

export const getAllMsg = async (req, res) => {
  // CHECK THIS LATER: GET ALL MSG WILL GIVE OTHER MSG RELATED TO POST ID
  const {id} = req.params, {sub} = req.user
  try {
    const msgPost = await IfindPost(id)
    if (!msgPost)
      return res.status(404).json({error: "Post not found"})
    if (msgPost.asker_id !== sub && msgPost.helper_id !== sub)
        return res.status(403).json({error: 'You are not authorized to perform this action'})
    if (msgPost.status !== 'claimed' || msgPost.mode !== 'online')
			return res.status(409).json({error: 'This post is not eligible for this operation'})

    const getMsgs = await prisma.sessionMessage.findMany({
      where: {
        request_id: id
      }
  })

  return res.status(200).json({succes: getMsgs})
  } catch (error) {
    console.log(error)
    return res.status(500).json({error: "An error occurred while retrieving data"})
  }
}


export const GamifInfo = async (req, res) => {
  const {id} = req.params
  try {
  
    // const userExist = await fetchUsers(req, [id])
    // if (!userExist.length)
    //   return res.status(404).json({error: "User not found"})
  
    const [totalXp, userBadges] = await Promise.all([getTotalXP(id), getUserBadges(id)])
    
    const stateLvlXp = calculateStats(totalXp)

    return res.status(200).json({ succes: {totalXp, stateLvlXp, userBadges}})
  } catch (error) {
      return res.status(500).json({error: "An error occurred while retrieving data"})
  }
}

export const leaderboard = async (req, res) => {

  try {
    const topHelper = await getLeaderBoard(req)
// no users are currently helping
    if (!topHelper.length)
      return res.status(200).json({ succes: []})

// i bring only the ids from the helpers
    const userIds = topHelper.map(users => users.user_id)

    const fetchedData = await fetchUsers(req, userIds)

    const corresUsers = topHelper.map((sortedHelper, index) => {

      // const currHelper = fetchedData.find(user => sortedHelper.user_id === user.id)

      // if array is empty the currhelper will be undefined
      const currHelper = fetchedData[index]

      // if (!currHelper)
      //   return null;

      const stats = calculateStats(sortedHelper._sum.amount)
  
      return {
        rank: index + 1,
        id: sortedHelper.user_id,
        username: currHelper?.username ?? "Unknown user",
        avatarUrl: currHelper?.avatarUrl ?? null,
        totalXp: sortedHelper._sum.amount,
        totalSessions: sortedHelper._count,
        level: stats.currLvl.level
      }
    })
// filter users that are not null 
    // const RightUsers = corresUsers.filter(users => users !== null)

    return res.status(200).json({success: corresUsers})
  } catch (error) {
    console.log(error)
    return res.status(500).json({error: "An error occurred while retrieving data"})
  }
}