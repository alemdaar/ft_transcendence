import jwt from 'jsonwebtoken';

export const authUser = (req, res, next) => {
  const authorization = req.headers.authorization;
    if (!authorization || !authorization.startsWith("Bearer "))
    {
      console.log('Unauthorized')
      return res.status(401).json({error: false, message: 'Unauthorized'})
    }
    const token = authorization.split(" ")[1];
    if (!token)
      return res.status(401).json({ error: 'Access denied: No token provided' });
    try {
      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      req.user = decoded;
      req.user.sub = Number(req.user.sub)
      next();
    }
    catch (err) {
      console.error("JWT error name:", err.name);
      console.error("JWT error message:", err.message);
      return res.status(401).json({error: 'Invalid or expired token'})
    }
}