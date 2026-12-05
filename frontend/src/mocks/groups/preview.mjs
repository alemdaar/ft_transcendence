import { createServer } from "vite";

export async function startGroupPreview({ port = 5192 } = {}) {
  const date = "2026-11-18T10:55:05.657Z";
  let authenticated = true;
  const profile = (id) => ({ id, username: "user_" + id, avatarUrl: null });
  const members = [
    { id: 1, userID: 65, role: "OWNER", joinedAt: date, profile: profile(65) },
    { id: 9, userID: 89, role: "MEMBER", joinedAt: date, profile: profile(89) },
    { id: 10, userID: 90, role: "ADMIN", joinedAt: date },
  ];
  let requests = [
    { id: 45, userID: 91, requestedAt: date, profile: profile(91) },
    { id: 46, userID: 92, requestedAt: date },
  ];
  const group = () => ({
    id: 7,
    name: "Minishell team",
    type: "team",
    campus: "Rabat",
    description: "A sample project team for testing group management.",
    memberLimit: 4,
    createdAt: date,
    _count: { members: members.length },
  });
  const vite = await createServer({
    server: { host: "127.0.0.1", port, strictPort: true, open: false },
    plugins: [
      {
        name: "group-management-test-fixture",
        configureServer(server) {
          server.middlewares.use(async (request, response, next) => {
            const url = new URL(request.url, "http://localhost");
            const path = url.pathname;
            if (!path.startsWith("/auth/") && !path.startsWith("/api/"))
              return next();
            const send = (data, status = 200) => {
              response.statusCode = status;
              response.setHeader("Content-Type", "application/json");
              response.end(JSON.stringify(data));
            };
            const user = {
              id: 65,
              username: "user_65",
              campus: "Rabat",
              points: 120,
            };
            if (path === "/auth/me")
              return authenticated
                ? send({ user })
                : send({ error: "Not authenticated" }, 401);
            if (path === "/auth/token")
              return authenticated
                ? send({
                    accessToken: "group-preview-placeholder",
                    expiresIn: 900,
                  })
                : send({ error: "Not authenticated" }, 401);
            if (path === "/auth/logout") {
              authenticated = false;
              return send({ message: "Signed out." });
            }
            if (path === "/auth/login") {
              authenticated = true;
              return send({ user });
            }
            if (path === "/auth/register" || path === "/auth/resend-code")
              return send({
                message: "Use the preview verification code: 123456.",
              });
            if (path === "/auth/verify-email") {
              let text = "";
              for await (const chunk of request) text += chunk;
              try {
                return JSON.parse(text).code === "123456"
                  ? send({ message: "Email verified." })
                  : send({ error: "Invalid verification code." }, 400);
              } catch {
                return send({ error: "Invalid JSON." }, 400);
              }
            }
            if (path.startsWith("/auth/") || !path.startsWith("/api/groups"))
              return send(
                { error: "This action is not available in the preview." },
                501,
              );
            if (request.method === "POST" || request.method === "DELETE")
              return send(
                { error: "This group action is not available in the preview." },
                501,
              );
            if (path === "/api/groups")
              return send({
                data: [group()],
                pagination: {
                  currentPage: 1,
                  totalPages: 1,
                  totalGroups: 1,
                  hasNextPage: false,
                  hasPrevPage: false,
                  limit: 4,
                },
              });
            if (path === "/api/groups/7") return send(group());
            if (path === "/api/groups/7/members")
              return send({ ProfilesLoaded: false, data: members });
            if (path === "/api/groups/7/join-request")
              return send({ ProfilesLoaded: false, data: requests });
            if (request.method !== "PATCH")
              return send({ error: "Unknown preview endpoint." }, 404);
            const roleMatch = path.match(
              /^\/api\/groups\/7\/members\/(\d+)\/role$/,
            );
            if (roleMatch) {
              const member = members.find(
                (member) => member.id === Number(roleMatch[1]),
              );
              if (!member) return send({ error: "Membership not found." }, 404);
              if (member.role === "OWNER")
                return send(
                  { error: "The owner role cannot be changed." },
                  409,
                );
              let text = "";
              for await (const chunk of request) text += chunk;
              let body;
              try {
                body = JSON.parse(text);
              } catch {
                return send({ error: "Invalid JSON." }, 400);
              }
              if (!["ADMIN", "MEMBER"].includes(body.role))
                return send({ error: "Invalid role." }, 400);
              member.role = body.role;
              return send({ message: "User is now " + body.role });
            }
            const decision = path.match(
              /^\/api\/groups\/7\/join-request\/(\d+)\/(approve|reject)$/,
            );
            if (!decision)
              return send({ error: "Unknown preview endpoint." }, 404);
            const pending = requests.find(
              (item) => item.id === Number(decision[1]),
            );
            if (!pending)
              return send({ error: "Join request not found." }, 404);
            if (decision[2] === "approve") {
              if (members.length >= 4)
                return send(
                  { error: "The group has reached its member limit." },
                  409,
                );
              members.push({
                id: Math.max(...members.map((member) => member.id)) + 1,
                userID: pending.userID,
                role: "MEMBER",
                joinedAt: date,
                profile: pending.profile,
              });
            }
            requests = requests.filter((item) => item.id !== pending.id);
            return send(
              {
                message:
                  decision[2] === "approve"
                    ? "Join request approved successfully. User is now a member."
                    : "Join request rejected.",
              },
              201,
            );
          });
        },
      },
    ],
  });
  await vite.listen();
  return vite;
}
