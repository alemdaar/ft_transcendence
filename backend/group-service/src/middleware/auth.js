import jwt from 'jsonwebtoken'

export const authenticate = (req, res, next) => {
  const { authorization: authHeader } = req.headers

  if (!authHeader) {
    res.set('WWW-Authenticate', 'Bearer')
    return res.status(401).json({
      error: 'Authorization header missing',
      code: 'NOT_AUTHENTICATED',
    })
  }

  const match = authHeader.match(/^Bearer +(\S+)$/i)
  if (!match) {
    res.set('WWW-Authenticate', 'Bearer error="invalid_request"')
    return res.status(401).json({
      error: 'Invalid access token',
      code: 'TOKEN_INVALID',
    })
  }

  const token = match[1]
  try {
    req.user = jwt.verify(token, process.env.JWT_SECRET, {
      algorithms: ['HS256'],
      issuer: 'user-service',
      audience: 'ft-transcendence-services',
    })
    req.user.sub = Number(req.user.sub)
    next()
  } catch (error) {
    if (error instanceof jwt.TokenExpiredError) {
      res.set('WWW-Authenticate', 'Bearer error="invalid_token"')
      return res.status(401).json({
        error: 'Access token expired',
        code: 'TOKEN_EXPIRED',
      })
    }
    res.set('WWW-Authenticate', 'Bearer error="invalid_token"')
    return res.status(401).json({
      error: 'Invalid access token',
      code: 'TOKEN_INVALID',
    })
  }
}
