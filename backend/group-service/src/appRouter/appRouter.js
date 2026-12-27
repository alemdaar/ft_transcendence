import Router from 'express';
import { rateLimit } from 'express-rate-limit';
import { healthcheck } from '../controller/healthcheck.js'
import { createGroup, getGroups, getOneGroup, deleteGroup} from '../controller/controll_groups.js'
import { joinGeneralGroup, joinTeamGroup, approveTeamJoin, rejectTeamJoin, getPendingRequest, getGroupMembers } from '../controller/joinGroup.js'
import {changeMembersRole} from '../controller/changeMemberRoles.js'
import { validate } from '../middleware/validate.js'
import { authenticate } from '../middleware/JWTauth.js'
import * as sch from '../ZODSchema/GroupSchema.js'
import { requireRole } from '../middleware/requireRole.js';

const appRouter = Router()
const groupRateLimit = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 300,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { error: 'Too many requests, please try again later.' }
})

appRouter.use(healthcheck)

appRouter.use(groupRateLimit)
appRouter.use(authenticate)

/*Group create, read, delete (upcoming: update)*/
appRouter.post('/groups', validate(sch.GroupSchema), createGroup)
appRouter.get('/groups', validate(sch.pageQuerySchema, 'query'), getGroups)
appRouter.get('/groups/:id', validate(sch.idParamSchema, 'params'), getOneGroup)
appRouter.delete('/groups/:id', validate(sch.idParamSchema, 'params'), deleteGroup)

/*join general group and request to join for team group*/
appRouter.post('/groups/:id/join', validate(sch.idParamSchema, 'params'), joinGeneralGroup)
appRouter.post('/groups/:id/join-request', validate(sch.idParamSchema, 'params'), joinTeamGroup)

/*list members and pending requests*/
appRouter.get(
    '/groups/:id/members',
    validate(sch.idParamSchema, 'params'),
    requireRole('OWNER', 'ADMIN', 'MEMBER'),
    getGroupMembers
)
appRouter.get(
    '/groups/:id/join-request',
    validate(sch.idParamSchema, 'params'),
    requireRole('OWNER', 'ADMIN'),
    getPendingRequest)

/*approve or reject request to join*/
appRouter.patch(
    '/groups/:id/join-request/:requestId/approve',
    validate(sch.idParamSchema, 'params'),
    validate(sch.reqIdSchema, 'params'),
    requireRole('OWNER', 'ADMIN'),
    approveTeamJoin
)
appRouter.patch(
    '/groups/:id/join-request/:requestId/reject',
    validate(sch.idParamSchema, 'params'),
    validate(sch.reqIdSchema, 'params'),
    requireRole('OWNER', 'ADMIN'),
    rejectTeamJoin
)

/*role promotion and demotion (MEMBER -> ADMIN/ ADMIN -> MEMBER)*/
appRouter.patch(
    '/groups/:id/members/:memberId/role',
    validate(sch.idParamSchema, 'params'),
    validate(sch.memberIdSchema, 'params'),
    validate(sch.roleBodySchema),
    requireRole('OWNER'),
    changeMembersRole
)

export default appRouter