import { gt } from "zod";
import * as confFile from "../config/gamification.js";
import { prisma } from "../instanceDb.js";


export async function earXpSession(tx, reqId, helperId) {

    await tx.pointEvent.create({
        data: {
            user_id: helperId,
            request_id: reqId,
            amount: confFile.XP_PER_SESSION
        }
    });
} 

export async function earnBadge(tx, helperId) {
    
    const totSession = await tx.pointEvent.count({
        where: {user_id: helperId}
    })

    // filter badge that must be inserted
    const totalBadges = confFile.BADGES.filter((element) => {
        return totSession >= element.requiredSessions
    })
    // constructing the elements into array
    const extractValues = totalBadges.map((element) => ({user_id: helperId, badge: element.name}))
    
    const myBadges = await tx.userBadge.createMany({
        // loop on the array and assign and skip duplication
        data: extractValues,
        skipDuplicates: true
    })
}

// GET INFO
export async function getTotalXP(userID) {

// to compute values across matching rows
    const calcuRows = await prisma.pointEvent.aggregate({
        where: {
            user_id: userID
        },
        _sum: {
            amount: true
        },
        _count: true
    })

    return {
        // we use nullish here if the user havent any row and give 0
        totalXp: calcuRows._sum.amount ?? 0,
        totalSessions: calcuRows._count
    }
}



export function calculateStats(totalXp) {
    
    const currLvl = confFile.LEVELS.findLast((element) => {
        return totalXp >= element.minXP
    })

    const nextLevel = confFile.LEVELS.find((element) => {
        return totalXp < element.minXP
    })


    const remainingXp = nextLevel ? nextLevel.minXP - totalXp : 0;

    const pourcentage = nextLevel ? Math.round(((totalXp - currLvl.minXP ) / (nextLevel.minXP - currLvl.minXP)) * 100) : 100
    return {
        currLvl,
        nextLevel: nextLevel ?? null,
        remainingXp,
        pourcentage
    }
}

export async function getUserBadges(userID) {

    const findBadges = await prisma.userBadge.findMany({
        where: {user_id: userID}
    })
    return findBadges
}

export async function getLeaderBoard(req) {
    
    const topHelper = await prisma.pointEvent.groupBy({
        by: ['user_id'],
        _sum: { amount: true},
        _count: true,
        having: {
            amount: {
                // greather than 0
                _sum: {gt: 0}
            }
        },
        orderBy: {
            _sum: {amount: 'desc'}
        },
        // max 10
        take: 10
    })
    return topHelper
}

export async function fetchUsers(req, usersIds) {
    
    const token = req.headers.authorization;
    try {
        
        const response = await fetch('http://localhost:3001/users/batch', {
        method: "POST",
        headers: {
            "Authorization": `${token}`,
            "Content-Type": "application/json"
        },
        body: JSON.stringify({
            "ids": usersIds
            })
        })
        if (!response.ok)
            throw new Error('Unexpected response from auth service')

        return await response.json();
    } catch (error){
        // when fetch fail
        console.log("B1 user verification failed:", error);
        return [];
    }
}
