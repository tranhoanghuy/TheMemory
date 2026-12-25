export default defineEventHandler(async (event) => {
  await userDb(event).auth.signOut({ scope: 'local' })
  return { ok: true }
})
