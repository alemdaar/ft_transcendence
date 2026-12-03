import express from 'express'
import appRouter from './appRouter/appRouter.js'

const app = express()

app.use(express.json())
app.use((err, req, res, next) => {
  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    return res.status(400).json({ error: 'Invalid JSON payload' });
  }
  next(err);
});

app.use('/', appRouter)

export default app