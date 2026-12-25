import Router from 'express';
import { healthcheck } from '../middleware/healthcheck.js'
import { authenticate } from '../middleware/auth.js'
import { validate } from '../middleware/validate.js'
import { requireRole } from '../middleware/requireRole.js';
import { upload, cleanupFileOnError } from '../middleware/multer_config.js';

import * as c_grp from '../controller/controll_groups.js'
import * as c_req from '../controller/controll_requests.js'
import * as c_mem from '../controller/controll_members.js'
import * as c_rsc from '../controller/controll_resources.js'

import * as sch from '../ZODSchema/sch_groups.js'
import { getMessages } from '../controller/controll_messages.js';

const appRouter = Router()

appRouter.use(healthcheck)

appRouter.use(authenticate)

/********************** GROUPS *********************/
appRouter.post(
	'/groups',
	validate(sch.GroupSchema),
	c_grp.createGroup
)

appRouter.delete(
	'/groups/:id',
	validate(sch.idParamSchema, 'params'),
	requireRole('OWNER'),
	c_grp.deleteGroup
)

/*UPDATE group name and description*/
appRouter.patch(
	'/groups/:id',
	validate(sch.idParamSchema, 'params'),
	validate(sch.uptBodySchema),
	requireRole('ADMIN', 'OWNER'),
	c_grp.updateGroup
)

appRouter.get(
	'/groups',
	validate(sch.pageQuerySchema, 'query'),
	c_grp.getGroups
)

appRouter.get(
	'/groups/:id',
	validate(sch.idParamSchema, 'params'),
	requireRole('ADMIN', 'OWNER', 'MEMBER'),
	c_grp.getOneGroup
)

/********************** MEMBERS *********************/
/*join general group*/
appRouter.post(
	'/groups/:id/join',
	validate(sch.idParamSchema, 'params'),
	c_mem.joinGeneralGroup
)

/*GET group members*/
appRouter.get(
	'/groups/:id/members',
	validate(sch.idParamSchema, 'params'),
	requireRole('OWNER', 'ADMIN', 'MEMBER'),
	c_mem.getGroupMembers
)

/*role promotion and demotion (MEMBER -> ADMIN/ ADMIN -> MEMBER)*/
appRouter.patch(
	'/groups/:id/members/:memberId/role',
	validate(sch.idParamSchema, 'params'),
	validate(sch.memberIdSchema, 'params'),
	validate(sch.roleBodySchema),
	requireRole('OWNER'),
	c_mem.changeMembersRole
)

/*DELETE member or leave group*/
appRouter.delete(
	'/groups/:id/members/:memberId',
	validate(sch.idParamSchema, 'params'),
	validate(sch.memberIdSchema, 'params'),
	requireRole('OWNER', 'ADMIN', 'MEMBER'),
	c_mem.deleteMember
)
/********************** REQUESTS *********************/

appRouter.post(
	'/groups/:id/join-request',
	validate(sch.idParamSchema, 'params'),
	c_req.joinTeamGroup
)

appRouter.get(
	'/groups/:id/join-request',
	validate(sch.idParamSchema, 'params'),
	requireRole('OWNER', 'ADMIN'),
	c_req.getPendingRequest
)

/*approve or reject request to join*/
appRouter.patch(
	'/groups/:id/join-request/:requestId/approve',
	validate(sch.idParamSchema, 'params'),
	validate(sch.reqIdSchema, 'params'),
	requireRole('OWNER', 'ADMIN'),
	c_req.approveTeamJoin
)

appRouter.patch(
	'/groups/:id/join-request/:requestId/reject',
	validate(sch.idParamSchema, 'params'),
	validate(sch.reqIdSchema, 'params'),
	requireRole('OWNER', 'ADMIN'),
	c_req.rejectTeamJoin
)
/********************** RESOURCES *********************/
/**
 * add resource
 */
appRouter.post(
	'/groups/:id/resources',
	validate(sch.idParamSchema, 'params'),
	validate(sch.addRscSchema),
	requireRole('OWNER', 'ADMIN', 'MEMBER'),
	c_rsc.addResource
)

/**
 * Add file resource
*/
appRouter.post(
	'/groups/:id/resources/file',
	validate(sch.idParamSchema, 'params'),
  requireRole('OWNER', 'ADMIN', 'MEMBER'),
  upload.single('file'),
  cleanupFileOnError,
  validate(sch.addFileResourceSchema),
  c_rsc.addFileResource
)

/**
 * update resource
*/
appRouter.patch(
	'/groups/:id/resources/:resourceId',
	validate(sch.idParamSchema, 'params'),
	validate(sch.resourceIdSchema, 'params'),
	validate(sch.updateResourceSchema),
	requireRole('OWNER', 'ADMIN', 'MEMBER'),
	c_rsc.updateResources
)

/**
 * get resources
 */
appRouter.get(
	'/groups/:id/resources',
	validate(sch.idParamSchema, 'params'),
	validate(sch.resourceQuerySchema, 'query'),
	requireRole('OWNER', 'ADMIN', 'MEMBER'),
	c_rsc.getAllResources
)

/**
 * get FILE resource
*/
appRouter.get(
	'/groups/:id/resources/:resourceId/file',
	validate(sch.idParamSchema, 'params'),
	validate(sch.resourceIdSchema, 'params'),
	requireRole('OWNER', 'ADMIN', 'MEMBER'),
	c_rsc.getFileResource
)

/**
 * delete resource
*/
appRouter.delete(
	'/groups/:id/resources/:resourceId',
	validate(sch.idParamSchema, 'params'),
	validate(sch.resourceIdSchema, 'params'),
	requireRole('OWNER', 'ADMIN', 'MEMBER'),
	c_rsc.deleteResource
)

/********************** MESSAGES *********************/
appRouter.get(
	'/groups/:id/messages',
	validate(sch.idParamSchema, 'params'),
	validate(sch.messageQuerySchema, 'query'),
	requireRole('OWNER', 'ADMIN', 'MEMBER'),
	getMessages
)
export default appRouter