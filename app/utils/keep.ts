import type { Hint } from './takeout'

/** Giữ tệp đang tải trong IndexedDB, để đóng tab hay mất điện vẫn tải tiếp được */
export interface Kept { key: string, who: string, file: File, at: number, hint?: Hint }
let db: Promise<IDBDatabase> | undefined
const open = () => db ??= new Promise((ok, no) => {
  const r = indexedDB.open('uploads', 1)
  r.onupgradeneeded = () => r.result.createObjectStore('files', { keyPath: 'key' })
  r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error)
})
async function run<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T | undefined> {
  try {
    const d = await open()
    return await new Promise((ok, no) => { const r = fn(d.transaction('files', mode).objectStore('files')); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error) })
  }
  catch { return undefined } // hết chỗ hoặc chế độ riêng tư: vẫn tải, chỉ không nối lại được sau khi đóng tab
}
export const keepFile = (k: Kept) => run('readwrite', s => s.put(k))
export const forgetFile = (key: string) => run('readwrite', s => s.delete(key))
export const forgetAll = () => run('readwrite', s => s.clear())
export const keptFiles = async () => (await run<Kept[]>('readonly', s => s.getAll())) ?? []
