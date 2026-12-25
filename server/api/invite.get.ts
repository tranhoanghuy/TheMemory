export default defineEventHandler(async (event) => {
  const token = String(getQuery(event).token ?? '')
  if (!/^[0-9a-f]{48}$/.test(token)) return { from: null }
  return { from: ((await userDb(event).rpc('invite_from', { token })).data as string | null) ?? null }
})
