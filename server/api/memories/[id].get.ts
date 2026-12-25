export default defineEventHandler(async event => getMemory(await requireMember(event), uuid(getRouterParam(event, 'id'))))
