/** Cắt mọi phiên của người này, kể cả máy đang bấm */
export default defineEventHandler(async (event) => {
  // Phiên đã bị cắt từ trước thì Supabase không cắt được máy nào, mà thư viện lại im lặng coi như xong
  const { db } = await requireUser(event)
  if (await cutOff(db)) throw fail(401, 'signed_out')
  const { error } = await db.auth.signOut({ scope: 'global' })
  if (error) { console.error('[auth] chưa đăng xuất được mọi thiết bị', error.status, error.code); throw fail(503, 'logout_failed') }
  return { ok: true }
})
