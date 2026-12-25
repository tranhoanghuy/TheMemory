import type { Me } from '#shared/types/api'
import { appendResponseHeader } from 'h3'

/** Gọi API. Khi dựng trang trên máy chủ: chuyển cookie vào, và trả cookie phiên mới về cho trình duyệt. */
export function useApi() {
  if (import.meta.client) return $fetch
  const event = useRequestEvent()!
  return (async (url: string, opts: Record<string, unknown> = {}) => {
    const cookie = (event.context.freshCookie ?? event.node.req.headers.cookie ?? '') as string
    const r = await $fetch.raw(url, { ...opts, headers: { cookie } })
    const set = r.headers.getSetCookie()
    if (set.length) {
      const jar = new Map(cookie.split('; ').filter(Boolean).map(c => [c.slice(0, c.indexOf('=')), c]))
      for (const c of set) {
        appendResponseHeader(event, 'set-cookie', c)
        const kv = c.split(';')[0]!
        jar.set(kv.slice(0, kv.indexOf('=')), kv)
      }
      event.context.freshCookie = [...jar.values()].join('; ')
    }
    return r._data
  }) as typeof $fetch
}

/** Người đang dùng máy này */
export const useMe = () => useState<Me | null>('me', () => null)
export const useProblem = () => useState<string | null>('problem', () => null)
/** Hỏi lại số thư, ngày quen nhau. Hỏng thì giữ số cũ. */
export async function refreshMe() { try { useMe().value = await $fetch<Me>('/api/me') } catch { /* lần sau hỏi lại */ } }
export async function loadMe() {
  const me = useMe(), problem = useProblem()
  try { me.value = await useApi()<Me>('/api/me'); problem.value = null }
  catch (e) { me.value = { signedIn: false }; problem.value = say(e) }
  return me.value
}
