<script setup lang="ts">
import type { Comment, Memory } from '#shared/types/api'

/** Lời qua lại về một tấm. Mở cạnh ảnh, không che hết ảnh: máy tính nằm bên phải, điện thoại nằm nửa dưới. */
const props = defineProps<{ item?: Slide, names: string[], me?: 0 | 1 }>()
const emit = defineEmits<{ count: [id: string, n: number] }>()
const box = useTemplateRef<HTMLDialogElement>('box'), end = useTemplateRef<HTMLElement>('end'), input = useTemplateRef<HTMLTextAreaElement>('input')
const list = ref<Comment[] | null>(null), text = ref(''), oops = ref(''), sure = ref(''), now = ref(Date.now())
const id = ref('') // tấm mà hộp đang mở; đóng thì rỗng. Lượt gửi, xóa về muộn chỉ được sửa những gì đang hiện khi vẫn là tấm này.
const working = reactive(new Set<string>()), busy = computed(() => working.has(id.value)) // tấm nào đang gửi thì chỉ khóa tấm đó
let timer = 0, turn = 0
const drafts = new Map<string, string>() // đóng lại giữa chừng thì lời đang viết vẫn còn

async function load(first = false) {
  const at = id.value, mine = ++turn
  try {
    const got = await $fetch<Comment[]>(`/api/memories/${at}/comments`)
    if (mine !== turn) return // đã gửi, xóa hoặc sang tấm khác trong lúc chờ
    const grew = got.length > (list.value?.length ?? 0)
    list.value = got; now.value = Date.now(); emit('count', at, got.length)
    if (grew) await bottom()
  }
  catch (e) { if (first && mine === turn) oops.value = say(e) }
}
const bottom = async () => { await nextTick(); end.value?.scrollIntoView({ block: 'end' }) }
async function open() {
  if (!props.item) return
  id.value = props.item.id; list.value = null; oops.value = ''; sure.value = ''; text.value = drafts.get(id.value) ?? ''
  box.value?.showModal()
  if (matchMedia('(pointer: fine)').matches) input.value?.focus()
  clearInterval(timer); timer = window.setInterval(() => { if (document.visibilityState === 'visible' && !busy.value) void load() }, 20e3) // người kia trả lời thì thấy, khỏi đóng mở lại
  await load(true)
}
function closed() { clearInterval(timer); turn++; if (text.value.trim()) drafts.set(id.value, text.value); else drafts.delete(id.value); id.value = '' }
/** Tấm không còn mở thì hỏi máy chủ số lời, vì danh sách đang có là của tấm khác */
async function recount(at: string) { const m = await $fetch<Memory>(`/api/memories/${at}`).catch(() => null); if (m && id.value !== at) emit('count', at, m.talk ?? 0) }
/** Việc vừa xong ở tấm at. Đang mở đúng tấm đó thì sửa danh sách; lượt tải bắt đầu từ trước đã cũ nên bỏ. */
async function settle(at: string, change: (l: Comment[]) => Comment[]) {
  if (id.value !== at) return recount(at)
  turn++; now.value = Date.now()
  if (!list.value) return load(true)
  list.value = change(list.value); emit('count', at, list.value.length)
}
async function send() {
  const line = text.value.trim(), at = id.value
  if (!line || busy.value) return
  working.add(at); oops.value = ''
  try {
    const c = await $fetch<Comment>(`/api/memories/${at}/comments`, { method: 'POST', body: { text: line } })
    drafts.delete(at)
    if (id.value === at) text.value = ''
    await settle(at, l => [...l.filter(v => v.id !== c.id), c]); if (id.value === at) await bottom()
  }
  catch (e) { if (id.value === at) oops.value = say(e) } // lời vừa viết vẫn nằm trong ô, hoặc trong nháp của tấm đó nếu đã đóng
  finally { working.delete(at); if (id.value === at) { await nextTick(); input.value?.focus() } }
}
async function drop(c: Comment) {
  if (sure.value !== c.id) { sure.value = c.id; return }
  const at = id.value
  working.add(at); oops.value = ''
  try { await $fetch(`/api/comments/${c.id}`, { method: 'DELETE' }); await settle(at, l => l.filter(v => v.id !== c.id)) }
  catch (e) { if (id.value === at) oops.value = say(e) }
  finally { working.delete(at); if (id.value === at) { sure.value = ''; input.value?.focus() } }
}
function key(e: KeyboardEvent) { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && matchMedia('(pointer: fine)').matches) { e.preventDefault(); void send() } }
onBeforeUnmount(() => clearInterval(timer))
defineExpose({ open, close: () => box.value?.close() })
</script>

<template>
  <dialog ref="box" class="talk" aria-label="Bình luận" @close="closed" @click.self="box?.close()">
    <div class="in">
      <header><h2>Bình luận</h2><button type="button" class="btn" @click="box?.close()">Đóng</button></header>
      <div class="said" role="log" aria-label="Các bình luận" tabindex="0">
        <p v-if="!list && !oops" class="soft">Đang tải</p>
        <p v-else-if="list && !list.length" class="soft">Chưa ai nói gì về tấm này.</p>
        <article v-for="c in list ?? []" :key="c.id">
          <h3>{{ names[c.by] }} <time :datetime="c.at">{{ agoText(c.at, now) }}</time></h3>
          <p>{{ c.text }}</p>
          <button v-if="c.by === me" type="button" class="link" :disabled="busy" @click="drop(c)">{{ sure === c.id ? 'Bấm lần nữa để xóa' : 'Xóa' }}</button>
        </article>
        <span ref="end" />
      </div>
      <form @submit.prevent="send">
        <p v-if="oops" class="error" role="alert">{{ oops }} <button v-if="!list" type="button" class="link" @click="oops = ''; load(true)">Tải lại</button></p>
        <label for="talk-text" class="sr-only">Viết bình luận</label>
        <div class="row"><textarea id="talk-text" ref="input" v-model="text" class="field" :readonly="busy" rows="2" maxlength="1000" placeholder="Viết bình luận" @keydown="key" /><button class="btn main" :disabled="busy || !text.trim()">Gửi</button></div>
      </form>
    </div>
  </dialog>
</template>

<style scoped>
.talk { border: 0; padding: 0; margin: 0 0 0 auto; width: min(400px, 100vw); height: 100dvh; max-height: none; max-width: none; background: var(--glass); color: var(--ink); box-shadow: var(--lift-2); overflow: hidden; }
.talk::backdrop { background: rgb(12 14 14 / .18); }
.in { height: 100%; display: grid; grid-template-rows: auto minmax(0, 1fr) auto; padding: 16px 20px calc(16px + env(safe-area-inset-bottom)); }
header { display: flex; justify-content: space-between; align-items: center; gap: 12px; } h2 { font: var(--text-heading); letter-spacing: 0; }
.said { overflow-y: auto; overscroll-behavior: contain; margin: 12px -20px 0; padding: 4px 20px 12px; }
.soft, time { color: var(--ink-soft); font: var(--text-small); }
article { padding: 12px 0; } article + article { border-top: 1px solid var(--rule); }
h3 { font: var(--text-label); } time { margin-left: 6px; } article p { overflow-wrap: anywhere; white-space: pre-line; }
.link { font: var(--text-small); }
form { border-top: 1px solid var(--rule-control); padding-top: 12px; } .row { display: flex; gap: 8px; align-items: flex-end; } textarea { flex: 1; min-width: 0; resize: none; } .error { margin: 0 0 10px; }
@media (max-width: 1023px) { .talk { margin: auto 0 0; width: 100vw; height: min(62dvh, 560px); } }
</style>
