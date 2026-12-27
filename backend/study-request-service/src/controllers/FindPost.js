import  {prisma}  from "../instanceDb.js"

export const IfindPost = async (id) => {
    
    const findedPost = await prisma.studentRequest.findUnique({
        where: {
            id: id
        }
    })
        
    return findedPost;
}

export const IfindSession = async (id) => {
    return await prisma.studySession.findUnique({
        where: { id },
        include: {
            request: true
        }
    })
}