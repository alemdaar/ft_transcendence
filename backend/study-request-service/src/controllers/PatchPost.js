import  {prisma}  from "../instanceDb.js"
import { IfindPost } from "./FindPost.js";

export const editPost = async (req, res) => {

    const {topic, description} = req.body;
    const {id} = req.params, {sub} = req.user
    try {
        const toEdit = await IfindPost(id)
        if (!toEdit)
            return res.status(404).json({ error: 'Post not found' });

        if (toEdit.asker_id !== sub)
            return res.status(403).json({ error: 'You are not authorized to perform this action' });

        if (toEdit.status !== 'open')
            return res.status(409).json({ error: 'This post is not eligible for this operation' });

        const edited = await prisma.studentRequest.update({
            where: {
                id: id,
                asker_id: sub,
                status: 'open'
            },
            data: {
                topic: topic,
                description: description
            }
        })
        return res.status(200).json({succes: edited})
    } catch (error) {
        if (error.code === "P2025")
            return res.status(409).json({error: "Post has changed or is no longer available. Please refresh and try again."})
        return res.status(500).json({error: "An error occurred while retrieving data"})
    }
}
