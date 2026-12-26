import type { SupabaseClient } from '@supabase/supabase-js'

/** Web mở ra Internet thì đặt SIGNUP_INVITE_ONLY=1, để người lạ không tự mở kho trên máy mình */
export function needInvite(invite?: string) { if (process.env.SIGNUP_INVITE_ONLY === '1' && !invite) throw fail(403, 'invite_only') }

/** Vào nhóm: có lời mời thì vào với người ấy, không thì mở kho mới */
export async function join(db: SupabaseClient, name: string, invite?: string) {
  needInvite(invite)
  ran(invite ? await db.rpc('accept_invite', { token: invite, my_name: name }) : await db.rpc('create_couple', { my_name: name }))
}
