<script setup lang="ts">
import type { SheetDialog } from '#components'
import type { News } from '#shared/types/api'

/** Người kia vừa thêm hay viết gì. Báo một lần, không đếm ngày, không cho người kia biết mình đã xem. */
const props = defineProps<{ names: string[], held?: boolean }>() // held: đang có khay tráng phim ở cùng chỗ
const emit = defineEmits<{ see: [reelId: string], clear: [] }>()
const it = ref<News | null>(null), shown = ref(false), sheet = useTemplateRef<InstanceType<typeof SheetDialog>>('sheet')
const later = useState('news-later', () => '') // "Để sau" chỉ có tác dụng tới lần mở web kế tiếp
const who = computed(() => it.value ? props.names[it.value.by]! : '')
const what = computed(() => {
  const n = it.value
  if (!n) return ''
  const did = [n.joined && 'vào kho', n.photos && `thêm ${n.photos} tấm`, n.wrote && `viết cho ${n.wrote} tấm`, n.talked && `bình luận ${n.talked} câu`, n.marked && `đánh dấu ${n.marked} tấm`].filter(Boolean) as string[]
  return `${who.value} vừa ${did.length > 1 ? `${did.slice(0, -1).join(', ')} và ${did.at(-1)}` : did[0]}`
})
const face = computed(() => it.value?.notes[0]?.memory ?? it.value?.comments[0]?.memory ?? it.value?.marks[0]?.memory ?? it.value?.added[0]?.memory)
/** Ghi chú, bình luận, dấu: bấm vào là mở đúng tấm đó trong chuyến của nó */
const said = computed(() => {
  const n = it.value
  if (!n) return []
  return [
    ...n.notes.map(v => ({ ...v, key: `n${v.memory.id}`, what: 'Ghi chú', mark: null })),
    ...n.comments.map((v, i) => ({ ...v, key: `c${i}`, what: 'Bình luận', mark: null })),
    ...n.marks.map(v => ({ ...v, text: '', key: `m${v.memory.id}`, what: markName(v.mark) })),
  ]
})
function visit(n: { reelId: string | null, memory: { id: string } }) { if (n.reelId) { sheet.value?.close(); void navigateTo({ path: `/chuyen-di/${n.reelId}`, query: { tam: n.memory.id } }) } }
/** Danh sách chỉ có vài mục mới nhất, phần còn lại nói bằng số */
const rest = computed(() => {
  const n = it.value, left = n ? [[n.wrote - n.notes.length, 'ghi chú'], [n.talked - n.comments.length, 'bình luận'], [n.marked - n.marks.length, 'dấu']].filter(v => Number(v[0]) > 0).map(v => v.join(' ')) : []
  return left.length > 1 ? `${left.slice(0, -1).join(', ')} và ${left.at(-1)}` : left[0]
})
const more = computed(() => it.value ? it.value.photos - it.value.added.length : 0)

async function ask() {
  const n = await $fetch<News | null>('/api/news').catch(() => null) // lời báo thêm, hỏng thì thôi
  if (sheet.value?.shown()) return
  it.value = n; shown.value = !!n && later.value !== mark(n)
  if (!shown.value) emit('clear')
}
/** Cùng một chuyện thì cùng một dấu; có thêm chuyện mới thì báo lại */
const mark = (n: News) => [n.joined, n.photos, n.wrote, n.talked, n.marked].join()
const back = () => { if (document.visibilityState === 'visible') void ask() }
onMounted(() => { void ask(); document.addEventListener('visibilitychange', back) })
onBeforeUnmount(() => document.removeEventListener('visibilitychange', back))

function done() { shown.value = false; emit('clear') }
function skip() { later.value = mark(it.value!); done() }
function seen() { void $fetch('/api/news/seen', { method: 'POST', body: { until: it.value!.until } }).catch(() => {}) } // hỏng thì lần sau báo lại
async function look() {
  seen()
  if (!face.value) return done()
  shown.value = false; await nextTick(); sheet.value?.open()
}
function go(reelId: string | null) { if (reelId) { sheet.value?.close(); emit('see', reelId) } }
</script>

<template>
  <aside v-if="shown && it && !held" class="news" :aria-label="`Mới từ ${who}`">
    <img v-if="face" :src="face.sm" alt="" crossorigin="anonymous">
    <div>
      <strong role="status">{{ what }}</strong>
      <div class="acts"><button type="button" class="btn lit" @click="look">{{ face ? 'Xem' : 'Biết rồi' }}</button><button v-if="face" type="button" class="btn" @click="skip">Để sau</button></div>
    </div>
  </aside>
  <SheetDialog ref="sheet" :title="`Mới từ ${who}`" @closed="emit('clear')">
    <template v-if="it">
      <ul v-if="said.length" class="notes">
        <li v-for="n in said" :key="n.key"><button type="button" @click="visit(n)"><img :src="n.memory.sm" :alt="altOf(n.memory)" crossorigin="anonymous"><span class="what"><MarkGlyph v-if="n.mark" :kind="n.mark" class="red" /><b>{{ n.what }}</b><q v-if="n.text" :class="{ hand: n.what === 'Ghi chú' }">{{ n.text }}</q></span></button></li>
      </ul>
      <p v-if="rest" class="tip">Còn {{ rest }} nữa, nằm ngay trên ảnh.</p>
      <template v-if="it.added.length">
        <h3>{{ it.photos }} tấm mới</h3>
        <ul class="film"><li v-for="a in it.added" :key="a.memory.id"><button type="button" @click="go(a.reelId)"><img :src="a.memory.sm" :alt="altOf(a.memory)" loading="lazy" crossorigin="anonymous"></button></li></ul>
        <p class="tip">Chạm vào một tấm để bày cả cuộn của nó lên bàn.<template v-if="more > 0"> Còn {{ more }} tấm nữa trong <NuxtLink to="/kho">Kho phim</NuxtLink>.</template></p>
      </template>
    </template>
  </SheetDialog>
</template>

<style scoped>
.news { position: fixed; right: max(var(--gutter), env(safe-area-inset-right)); bottom: calc(84px + var(--nav) + env(safe-area-inset-bottom)); z-index: var(--z-nav); display: flex; gap: 14px; align-items: center; max-width: min(440px, calc(100vw - 24px)); padding: 12px; background: var(--film); color: #F4EDE6; box-shadow: var(--lift-2); }
.news img { flex: none; width: 84px; height: 84px; object-fit: cover; } strong { font: var(--text-label); overflow-wrap: anywhere; }
.acts { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 10px; } .news .btn.lit { background: #F4EDE6; color: #15110F; border-color: #F4EDE6; } .news .btn:not(.lit) { background: none; color: inherit; border-color: #8d8078; }
.notes li + li { border-top: 1px solid var(--mount-edge); }
.notes button { display: flex; gap: 14px; align-items: flex-start; width: 100%; padding: 12px 0; border: 0; background: none; color: inherit; text-align: left; cursor: pointer; }
.notes img { flex: none; width: 96px; height: 72px; object-fit: cover; }
.what { min-width: 0; } .what b { display: block; font: var(--text-small); color: var(--ink-soft); } .red { color: var(--wax); display: block; }
.notes q { quotes: none; font: var(--text-body); } .notes q.hand { font: var(--text-note); }
.notes q { min-width: 0; overflow-wrap: anywhere; white-space: pre-line; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 5; overflow: hidden; }
h3 { font: var(--text-label); margin: 16px 0 10px; }
.film { display: grid; grid-template-columns: repeat(auto-fill, minmax(104px, 1fr)); gap: 3px; padding: 3px; background: var(--film); }
.film button { display: block; width: 100%; padding: 0; border: 0; background: none; cursor: pointer; } .film img { display: block; width: 100%; aspect-ratio: 1; object-fit: cover; }
.film button:focus-visible { box-shadow: inset 0 0 0 3px #fff, 0 0 0 3px var(--ink); position: relative; }
.tip { margin-top: 12px; font: var(--text-small); color: var(--ink-soft); }
@media (max-width: 760px) { .news { right: 12px; left: 12px; max-width: none; } }
</style>
