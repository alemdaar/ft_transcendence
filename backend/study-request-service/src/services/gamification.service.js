import * as confFile from "../config/gamification";
import { prisma } from "../instanceDb";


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
export async function getTotalXP(sub) {

// to compute values across matching rows
    const calcuRows = await prisma.pointEvent.aggregate({
        where: {
            user_id: sub
        },
        _sum: {
            amount: true
        },
        _count: true
    })

    return {
        totalXp: calcuRows._sum.amount ?? 0,
        totalSessions: calcuRows._count
    }
}


export function calculateLevel(totalXp) {
    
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

export async function getUserBadges(sub) {

    const findBadges = await prisma.userBadge.findMany({
        where: {user_id: sub}
    })
    return findBadges
}