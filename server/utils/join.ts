import type { SupabaseClient } from '@supabase/supabase-js'

/** Vào nhóm: có lời mời thì vào với người ấy, không thì mở kho mới */
export async function join(db: SupabaseClient, name: string, invite?: string) {
  ran(invite ? await db.rpc('accept_invite', { token: invite, my_name: name }) : await db.rpc('create_couple', { my_name: name }))
}
