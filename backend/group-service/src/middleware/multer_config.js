import multer from 'multer'
import path from 'node:path'
import { unlink } from 'node:fs/promises';
import { randomUUID } from 'node:crypto'

export const cleanupFileOnError = (req, res, next) => {
    // event listner on response finish
    // when Express deliver the response to the client the callback function will be runned
    res.on('finish', () => {
        if (res.statusCode >= 400 && req.file?.path) {
            unlink(req.file.path).catch(() => {});
        }
    });
    next();
};

const ALLOWED_TYPES = new Map([
  ['application/pdf', ['.pdf']],
  ['image/jpeg', ['.jpg', '.jpeg']],
  ['image/png', ['.png']],
  ['image/webp', ['.webp']],
  ['text/plain', ['.txt']],
  ['text/markdown', ['.md']],
])

const storage = multer.diskStorage({
    destination: 'uploads/resources',
    filename: (req, file, cb) => {
        const ext = path.extname(file.originalname).toLowerCase()
        const uniqueName = randomUUID()
        cb(null, `${uniqueName}${ext}`)
    }
})

const fileFilter = (req, file, cb) => {
    const allowedExts = ALLOWED_TYPES.get(file.mimetype)
    const ext = path.extname(file.originalname).toLowerCase()

    if (!allowedExts || !allowedExts.includes(ext)) {
        const err = new Error('Unsupported file type. Allowed: PDF, JPG, PNG, WEBP, TXT, MD.')
        err.status = 400
        return cb(err)
    }
    cb(null, true)
}

export const upload = multer({
    storage,
    fileFilter,
    limits: {
      fileSize: 5 * 1024 * 1024, // 5 MB
      files: 1,
    },
})
