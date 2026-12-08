// import jwt from 'jsonwebtoken';

// export const authUser = (req, res, next) => {
//   const authorization = req.headers.authorization;
//     if (!authorization || !authorization.startsWith("Bearer "))
//     {
//       console.log('Unauthorized')
//       return res.status(401).json({error: false, message: 'Unauthorized'})
//     }
//     const token = authorization.split(" ")[1];
//     if (!token)
//       return res.status(401).json({ error: 'Access denied: No token provided' });
//     try {
//       const decoded = jwt.verify(token, process.env.JWT_SECRET);
//       req.user = decoded;
//       req.user.sub = Number(req.user.sub)
//       next();
//     }
//     catch (err) {
//       console.error("JWT error name:", err.name);
//       console.error("JWT error message:", err.message);
//       if (err instanceof jwt.TokenExpiredError)
//           return res.status(401).json({error: "Access token expired", code: "TOKEN_EXPIRED"});
//       return res.status(401).json({error: "Invalid access token", code: "TOKEN_INVALID"});

//     }
// }

import jwt from 'jsonwebtoken';

export const authUser = (req, res, next) => {
    const authorization = req.headers.authorization;

    // Missing authentication credentials.
    if (!authorization) {
        res.set("WWW-Authenticate", 'Bearer realm="peer-service"');

        return res.status(401).json({
            error: "Not authenticated",
            code: "NOT_AUTHENTICATED"
        });
    }

    // Extract a single token, allowing one or more spaces after Bearer.
    const match = authorization.match(/^Bearer +(\S+)$/i);

    // Incorrect Authorization header format.
    if (!match) {
        res.set("WWW-Authenticate", 'Bearer realm="peer-service"');

        return res.status(401).json({
            error: "Invalid access token",
            code: "TOKEN_INVALID"
        });
    }

    const token = match[1];

    try {
        const decoded = jwt.verify(token, process.env.JWT_SECRET);

        req.user = decoded;
        req.user.sub = Number(decoded.sub);

        next();
    }
    catch (err) {
        // Standard challenge for expired or invalid tokens.
        res.set("WWW-Authenticate", 'Bearer error="invalid_token"');

        // Expired JWT.
        if (err instanceof jwt.TokenExpiredError)
            return res.status(401).json({
                error: "Access token expired",
                code: "TOKEN_EXPIRED"
            });

        // Invalid JWT, malformed JWT or invalid signature.
        return res.status(401).json({
            error: "Invalid access token",
            code: "TOKEN_INVALID"
        });
    }
};