import  {prisma}  from "../instanceDb.js"
import { IfindPost } from "./FindPost.js";

export const deltePost = async (req, res) => {
    const {id} = req.params, {sub} = req.user
    try {
        const toDelete = await IfindPost(id)
        if (!toDelete)
            return res.status(404).json({ error: 'Post not found' });

        if (toDelete.asker_id !== sub)
            return res.status(403).json({ error: 'You are not authorized to perform this action' });

        if (toDelete.status !== 'open')
            return res.status(409).json({ error: 'This post is not eligible for this operation' });
        
        const delePost = await prisma.studentRequest.delete({
            where: {
                id: id,
                asker_id: sub,
                status: 'open'
            }
        })
        return res.status(200).json({succes: delePost})
    }  catch(err) {
        if (err.code === 'P2025')
            return res.status(409).json({error: "Post has changed or is no longer available. Please refresh and try again."})
        return res.status(500).json({error: 'An error occurred while retrieving data'})
    }
}
