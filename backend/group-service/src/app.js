import express from 'express'
import appRouter from './appRouter/appRouter.js'
import multer from 'multer';

const app = express()

app.use(express.json())

app.use('/', appRouter)

app.use((err, _req, res, next) => {
	if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
		return res.status(400).json({ error: 'Invalid JSON payload' });
	}
	if (err instanceof multer.MulterError) {
    	if (err.code === 'LIMIT_FILE_SIZE') {
    		return res.status(400).json({ error: 'File size exceeds the 5MB limit.' });
		}
  		return res.status(400).json({ error: err.message });
  	}
	if (err.status === 400) {
    	return res.status(400).json({ error: err.message });
	}	
  	next(err);
});

export default app