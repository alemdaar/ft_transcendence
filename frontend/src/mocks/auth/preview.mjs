const maxAvatarBytes = 3 * 1024 * 1024;
const uploadWindow = 15 * 60 * 1000;

async function readJson(request) {
  let text = "";
  for await (const chunk of request) text += chunk;
  return JSON.parse(text);
}

export function createAuthPreview() {
  let authenticated = true;
  let avatar = null;
  let attempts = [];
  const user = {
    id: 65,
    username: "user_65",
    displayname: null,
    location: null,
    avatarUrl: null,
    campus: "Rabat",
    points: 120,
  };

  return async function authPreview(request, response, path, send) {
    const { method } = request;
    try {
      if (method === "GET" && path === "/auth/42") {
        authenticated = true;
        response.writeHead(302, { Location: "/" }).end();
        return;
      }
      if (method === "GET" && path === user.avatarUrl && avatar) {
        response.writeHead(200, { "Content-Type": avatar.type }).end(avatar.bytes);
        return;
      }
      if (method === "POST" && path === "/auth/login") {
        authenticated = true;
        return send({ user });
      }
      if (method === "POST" && ["/auth/register", "/auth/resend-code"].includes(path)) {
        return send({ message: "Use the preview verification code: 123456." });
      }
      if (method === "POST" && path === "/auth/verify-email") {
        const { code } = await readJson(request);
        return code === "123456"
          ? send({ message: "Email verified successfully", authorizationUrl: "/auth/42" })
          : send({ error: "Invalid verification code." }, 400);
      }
      if (!authenticated) return send({ error: "Not authenticated" }, 401);
      if (method === "GET" && path === "/auth/me") return send({ user });
      if (method === "PATCH" && path === "/auth/me") {
        const fields = await readJson(request);
        if ("avatarUrl" in fields && fields.avatarUrl !== null) {
          return send({ error: "Only null is accepted for avatarUrl." }, 400);
        }
        if ("displayname" in fields) user.displayname = fields.displayname;
        if ("location" in fields) user.location = fields.location;
        if (fields.avatarUrl === null) {
          user.avatarUrl = null;
          avatar = null;
        }
        return send({ user });
      }
      if (method === "POST" && path === "/auth/me/avatar") {
        const now = Date.now();
        attempts = attempts.filter((time) => now - time < uploadWindow);
        if (attempts.length >= 5) {
          const retryAfter = Math.ceil((attempts[0] + uploadWindow - now) / 1000);
          response.setHeader("Retry-After", String(retryAfter));
          return send({ error: "Too many upload attempts." }, 429);
        }
        attempts.push(now);
        const chunks = [];
        let size = 0;
        for await (const chunk of request) {
          size += chunk.length;
          if (size > maxAvatarBytes + 16384) return send({ error: "Image exceeds 3 MB." }, 413);
          chunks.push(chunk);
        }
        const data = await new Response(Buffer.concat(chunks), {
          headers: { "Content-Type": request.headers["content-type"] ?? "" },
        }).formData();
        const file = data.get("avatar");
        if (!(file instanceof File) || !file.size || !["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
          return send({ error: "Choose a PNG, JPEG, or WebP image." }, 400);
        }
        if (file.size > maxAvatarBytes) return send({ error: "Image exceeds 3 MB." }, 413);
        avatar = { type: file.type, bytes: Buffer.from(await file.arrayBuffer()) };
        user.avatarUrl = `/auth/avatars/preview-${crypto.randomUUID()}`;
        return send({ user });
      }
      if (method === "POST" && path === "/auth/token") {
        return send({ accessToken: "group-preview-placeholder", expiresIn: 900 });
      }
      if (method === "POST" && path === "/auth/logout") {
        authenticated = false;
        return send({ message: "Signed out." });
      }
      return send({ error: "This action is not available in the preview." }, 501);
    } catch {
      return send({ error: "Invalid preview request." }, 400);
    }
  };
}
