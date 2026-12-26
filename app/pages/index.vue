<script setup lang="ts">
import type { MemoryEdit, ReelDrawer, ShareSheet, TableSpace, UndoNotice, UploadGate } from '#components'
import type { Memory, ReelPage, RollInfo } from '#shared/types/api'
import { TABLE_MAX, TABLE_MAX_PHONE } from '#shared/utils/limits'

const route = useRoute(), router = useRouter(), api = useApi(), me = useMe()
const { jobs, arrivals } = useUploads()
const space = useTemplateRef<InstanceType<typeof TableSpace>>('space')
const gate = useTemplateRef<InstanceType<typeof UploadGate>>('gate')
const drawer = useTemplateRef<InstanceType<typeof ReelDrawer>>('drawer')
const edit = useTemplateRef<InstanceType<typeof MemoryEdit>>('edit')
const shareSheet = useTemplateRef<InstanceType<typeof ShareSheet>>('shareSheet')
const notice = useTemplateRef<InstanceType<typeof UndoNotice>>('notice')

const agent = import.meta.server ? useRequestHeader('user-agent') ?? '' : ''
const phone = () => import.meta.server ? /Mobi/.test(agent) : innerWidth < 760
const small = useState('small', phone) // máy chủ đoán theo tên trình duyệt để vẽ sẵn bàn
const today = () => new Intl.DateTimeFormat('sv-SE', import.meta.server ? { timeZone: 'Asia/Ho_Chi_Minh' } : {}).format(new Date())

const { data, error, refresh, status } = await useAsyncData<ReelPage>('table', () => api<ReelPage>('/api/reels/view', {
  query: { id: route.query.cuon, day: route.query.ngay, from: route.query.tu, size: phone() ? TABLE_MAX_PHONE : TABLE_MAX, today: today() },
}), { watch: [() => route.query.cuon, () => route.query.ngay, () => route.query.tu], deep: true })

const { data: rolls, refresh: reroll } = await useAsyncData<RollInfo[]>('rolls', () => api<RollInfo[]>('/api/rolls'), { default: () => [] })
const back = () => { if (document.visibilityState === 'visible' && rolls.value.length) void reroll() } // để máy qua đêm, sáng ra nhìn lại thì đã tới giờ
onMounted(() => document.addEventListener('visibilitychange', back)); onBeforeUnmount(() => document.removeEventListener('visibilitychange', back))
const reel = computed(() => data.value?.reel ?? null)
const items = computed<Slide[]>(() => data.value?.items.map((m, i) => ({ ...m, no: data.value!.from + i + 1 })) ?? [])
const names = computed(() => [0, 1].map(s => me.value?.people?.find(p => p.slot === s)?.name ?? 'Người ấy'))
const together = computed(() => { const m = me.value; return m?.day ? `Ngày thứ ${m.day.toLocaleString('vi-VN')} ${m.people!.length > 1 ? `của ${names.value.join(' và ')}` : 'bên nhau'}` : undefined })
const more = computed(() => !!data.value && !data.value.picked && data.value.total > data.value.items.length)
const last = computed(() => !!data.value && data.value.from + data.value.items.length >= data.value.total)
const reasons = { pinned: 'cuộn đang ghim', this_day: 'ngày này năm trước', latest: '', chosen: '' }
const subtitle = computed(() => {
  const d = data.value
  if (!d?.reel) return ''
  const when = d.day ? longDate(d.day) : reelWhen(d.reel)
  const what = d.picked ? `đang bày ${d.items.length} trong ${d.total} tấm` : more.value ? `tấm ${d.from + 1} đến ${d.from + d.items.length} trên ${d.total}` : d.day ? `${d.total} tấm` : countOf(d.reel)
  // \n: điện thoại xuống dòng ở đây, máy tính nối bằng dấu phẩy
  return [when, [what, reasons[d.reason]].filter(Boolean).join(', ')].filter(Boolean).join('\n')
})
const go = (q: Record<string, string | undefined>) => router.push({ query: q })
const nextBatch = () => go({ ...route.query as Record<string, string>, cuon: reel.value!.id, tu: last.value ? undefined : String(data.value!.from + data.value!.items.length) })

/* Đang đổi sang cuộn hoặc ngày khác: ô ngày sáng ngay, phim cũ nhạt đi trong lúc chờ */
const want = computed(() => [route.query.cuon, route.query.ngay, route.query.tu].join()), have = ref(want.value)
watch(data, () => { have.value = want.value })
const moving = computed(() => status.value === 'pending' && want.value !== have.value)
const day = computed(() => moving.value ? String(route.query.ngay ?? '') || null : data.value?.day ?? null)
const going = computed(() => { const i = data.value?.days.findIndex(d => d.day === day.value) ?? -1; return route.query.cuon !== reel.value?.id ? 'Đang bày cuộn khác' : day.value ? `Đang bày Ngày ${i + 1}` : 'Đang bày cả chuyến' })

/* Ảnh mới về thì bày thêm lên bàn, nhưng không đụng vào bàn khi đang xem một tấm */
let busy = false, stale = false, timer = 0
const doneNow = () => jobs.value.filter(j => j.state === 'done').map(j => j.key), laid = ref(doneNow()) // tấm tráng xong đã được bày rồi: bàn có trống lại thì cũng không phải đang chờ nó
async function lay() { const keys = doneNow(); await refresh(); laid.value = keys }
function renew() { clearTimeout(timer); timer = window.setTimeout(() => { if (busy) stale = true; else void lay() }, reel.value ? 600 : 0) } // bàn còn trống thì bày ngay
watch(arrivals, () => { renew(); void reroll() })
function hold(on: boolean) { busy = on; if (!on && stale) { stale = false; renew() } }
onBeforeUnmount(() => clearTimeout(timer))

function saved(m: Memory) {
  const at = data.value!.items.findIndex(v => v.id === m.id), moved = data.value!.items[at]?.date !== m.date
  if (at >= 0) data.value!.items[at] = m
  if (moved) stale = true // đổi ngày có thể đổi cả cuộn: bày lại sau khi đặt tấm này xuống
}
async function like(m: Slide) {
  const favorite = !m.favorite
  saved({ ...m, favorite }) // khoanh ngay dưới tay, hỏng thì trả lại
  try { await $fetch(`/api/memories/${m.id}`, { method: 'PATCH', body: { favorite } }) }
  catch (e) { saved(m); notice.value?.show(say(e)) }
}
async function forget(id: string) {
  const set = (recall: boolean) => $fetch(`/api/memories/${id}`, { method: 'PATCH', body: { recall } })
  try { await set(false); notice.value?.show('Sẽ không gợi lại tấm này nữa', () => void set(true).catch(e => notice.value?.show(say(e)))) }
  catch (e) { notice.value?.show(say(e)) }
}
async function forgetReel(id: string) {
  try {
    const r = await recallReel(id, false)
    notice.value?.show(hiddenText(r), r.ids.length ? () => void recallMany(r.ids, true).then(() => notice.value?.show('Đã gợi lại như cũ'), e => notice.value?.show(say(e))) : undefined)
  }
  catch (e) { notice.value?.show(say(e)) }
}
async function remove(m: Slide) {
  try { await $fetch(`/api/memories/${m.id}`, { method: 'PATCH', body: { deleted: true } }) }
  catch (e) { return notice.value?.show(say(e)) }
  space.value?.put()
  stale = true
  notice.value?.show('Đã xóa tấm này', async () => {
    try { await $fetch(`/api/memories/${m.id}`, { method: 'PATCH', body: { deleted: false } }); renew() }
    catch (e) { notice.value?.show(say(e)) }
  })
}
const first = computed(() => jobs.value.find(j => ['sending', 'developing', 'offline'].includes(j.state)) ?? jobs.value.findLast(j => j.state === 'done' && !laid.value.includes(j.key)) ?? null) // tráng xong thì giữ tấm đó trong khung tới lúc bàn bày ra
const told = ref(false) // đã báo xong chuyện mới của người kia thì mới gợi chuyện cũ
async function reveal(id: string) { await reroll(); await see(id) }
async function see(id: string) { if (route.query.cuon === id) await refresh(); else await go({ cuon: id }) }
</script>

<template>
  <div>
    <div v-if="error" class="lost">
      <h1>{{ codeOf(error) === 'not_found' ? 'Cuộn này không còn nữa' : 'Chưa bày được bàn' }}</h1>
      <p>{{ say(error) }}</p>
      <button v-if="codeOf(error) === 'not_found'" type="button" class="btn" @click="go({})">Về bàn hôm nay</button>
      <button v-else type="button" class="btn" @click="refresh()">Tải lại</button>
    </div>
    <TableSpace
      v-else ref="space" :items="items" :names="names" :me="me?.slot" :title="reel ? reelTitle(reel) : 'Bàn sáng'" :subtitle="subtitle" :together="together" :aria-busy="status === 'pending'" :waiting="moving"
      :store-key="`${reel?.id}:${data?.day ?? ''}:${data?.from ?? 0}`"   :phone="small" :inset="(data && data.days.length > 1 ? 62 : 0) + (rolls.length ? 56 : 0)"
      @busy="hold" @note="edit?.open($event, 'note')" @edit="edit?.open($event, 'info')" @like="like" @patch="saved" @share="shareSheet?.open([$event.id])" @remove="remove"
    >
      <template #top>
        <button v-if="reel" type="button" class="btn" @click="drawer?.open()">Đổi cuộn</button>
      </template>
      <template v-if="(data && data.days.length > 1) || rolls.length" #days>
        <RollBar v-if="rolls.length" :rolls="rolls" :names="names" :me="me?.slot" :today="today()" @see="reveal" />
        <DayStrip v-if="data && data.days.length > 1" :days="data.days" :current="day" :total="reel!.total" @pick="go({ cuon: reel!.id, ngay: $event ?? undefined })" />
      </template>
      <template v-if="more || data?.picked" #bottom>
        <NuxtLink v-if="data?.picked" :to="`/kho#r-${reel!.id}`" class="btn">Xem đủ {{ data.total }} tấm trong Kho phim</NuxtLink>
        <button v-else type="button" class="btn" @click="nextBatch">{{ last ? 'Bày lại từ đầu' : 'Bày tấm tiếp' }}</button>
      </template>
      <template #empty>
        <div class="empty">
          <RollBar v-if="rolls.length" :rolls="rolls" :names="names" :me="me?.slot" :today="today()" @see="reveal" />
          <button type="button" class="film-scale" @click="gate?.pick()">
            <DevelopFrame v-if="first" :job="first" class="hole" /><span v-else class="hole" />
            <strong>{{ first?.state === 'done' ? 'Đang bày lên bàn' : first ? `Đang tráng, ${percent(first)}%` : 'Tấm đầu tiên của hai đứa' }}</strong>
          </button>
          <div class="ask">
            <p v-if="together" class="together">{{ together }}</p>
            <button type="button" class="btn main" @click="gate?.pick()">Thêm ảnh</button>
            <p>{{ small ? 'Chọn nhiều tấm một lần cũng được.' : 'Hoặc kéo ảnh, video thả vào đây, hoặc dán.' }} Ngày và nơi chụp sẽ tự điền từ tệp.</p>
          </div>
        </div>
      </template>
    </TableSpace>
    <p class="wait" role="status"><span v-if="moving">{{ going }}</span></p>
    <UploadGate ref="gate" />
    <UploadTray @see="see" />
    <ReelDrawer ref="drawer" :current="reel" @pick="go({ cuon: $event })" @changed="refresh()" @forget="forgetReel" />
    <MemoryEdit ref="edit" @saved="saved" @remove="remove" />
    <NewsCard :names="names" :held="!!jobs.length" @see="see" @clear="told = true" />
    <RecallCard v-if="told && !route.query.cuon && !jobs.length" :names="names" :today="today()" @see="go({ cuon: $event })" @hidden="forget" @hidden-reel="forgetReel" />
    <ShareSheet ref="shareSheet" />
    <MainNav :calm="!reel" @add="gate?.pick()" />
    <UndoNotice ref="notice" />
  </div>
</template>

<style scoped>
.empty { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 32px; background: var(--table-light), var(--glass); padding: 80px 16px 40px; }
.empty > button { --mm: clamp(4.6px, 1.35vmin, 8px); position: relative; width: var(--mount-size); height: var(--mount-size); background: var(--mount); border: 1px solid var(--mount-edge); border-radius: var(--radius-mount); box-shadow: var(--lift-1); transform: rotate(-1.4deg); cursor: pointer; color: var(--on-mount); display: grid; place-items: center; }
.hole { width: var(--frame-long); height: var(--frame-short); background: var(--glass-hot); box-shadow: inset 0 0 0 1px var(--mount-edge); border-radius: var(--radius-frame); }
.empty strong { position: absolute; left: 0; right: 0; bottom: calc(3.6 * var(--mm)); font: var(--text-label); font-size: clamp(.9375rem, calc(2.6 * var(--mm)), 1.25rem); font-variant-numeric: tabular-nums; }
.ask { text-align: center; max-width: 34ch; } .ask p { margin-top: 14px; color: var(--ink-soft); } .ask .together { margin: 0 0 14px; }
.wait span { position: fixed; left: 50%; top: 46%; transform: translateX(-50%); z-index: var(--z-nav); padding: 10px 16px; background: var(--ink); color: var(--glass); font: var(--text-label); border-radius: var(--radius-control); animation: late 1ms 300ms backwards; } @keyframes late { from { visibility: hidden; } }
.lost { position: fixed; inset: 0; display: flex; flex-direction: column; align-items: flex-start; justify-content: center; gap: 14px; padding: var(--gutter); background: var(--table-light), var(--glass); }
</style>
