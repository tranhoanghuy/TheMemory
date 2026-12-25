<script setup lang="ts">
import type { AskDialog, FilmTin, LetterRecorder, SheetDialog, UploadGate } from '#components'
import type { Letter, LetterInfo, LetterList } from '#shared/types/api'

useHead({ title: 'Thư hẹn ngày' })
const api = useApi(), me = useMe(), gate = useTemplateRef<InstanceType<typeof UploadGate>>('gate')
const { data, error: lost, refresh } = await useAsyncData('letters', () => api<LetterList>('/api/letters'))
const nameOf = (l: LetterInfo | Letter) => l.by === me.value?.slot ? 'bạn' : me.value?.people?.find(p => p.slot === l.by)?.name ?? 'người ấy'
const sealed = computed(() => data.value?.items.filter(l => l.days) ?? [])
const ready = computed(() => data.value?.items.filter(l => !l.days && !l.opened) ?? [])
const opened = computed(() => data.value?.items.filter(l => !l.days && l.opened).reverse() ?? [])

/* Viết thư */
const kind = ref<'text' | 'audio' | 'video'>('text'), text = ref(data.value?.draft?.text ?? ''), day = ref(data.value?.draft?.opensOn ?? ''), tape = ref<Blob | null>(null)
const kinds = [['text', 'Viết'], ['audio', 'Ghi âm'], ['video', 'Quay video']] as const
const kept = ref(text.value), busy = ref(false), sent = ref<number | null>(null), error = ref(''), told = ref('')
const vn = (add: number) => new Date(Date.now() + 7 * 3600e3 + add * 864e5).toISOString().slice(0, 10)
const min = vn(1), max = vn(10950)
const sure = useTemplateRef<InstanceType<typeof SheetDialog>>('sure'), page = useTemplateRef<InstanceType<typeof SheetDialog>>('page')
const unsaved = computed(() => !!tape.value || text.value.trim() !== kept.value.trim())
const asker = useTemplateRef<InstanceType<typeof AskDialog>>('asker'), rec = useTemplateRef<InstanceType<typeof LetterRecorder>>('rec')
const onAir = () => { if (rec.value?.busy) error.value = kind.value === 'video' ? 'Đang quay. Dừng quay trước đã.' : 'Đang ghi. Dừng ghi trước đã.'; return !!rec.value?.busy }
async function turn(k: typeof kind.value) {
  if (k === kind.value || onAir() || (tape.value && !await asker.value?.ask({ title: 'Bỏ bản vừa ghi?', text: 'Bản này chưa niêm phong. Đổi cách làm thư thì nó mất hẳn.', yes: 'Bỏ bản này', no: 'Giữ lại' }))) return
  tape.value = null; kind.value = k; error.value = ''
}
async function keepDraft() {
  busy.value = true; error.value = ''; told.value = ''
  try { await $fetch('/api/letters/draft', { method: 'PUT', body: { text: text.value, opensOn: day.value || null } }); kept.value = text.value; told.value = 'Đã lưu nháp. Chỉ mình bạn thấy.' }
  catch (e) { error.value = say(e) }
  finally { busy.value = false }
}
function ask() {
  told.value = ''; error.value = ''
  if (onAir()) return
  if (kind.value === 'text' ? !text.value.trim() : !tape.value) error.value = kind.value === 'text' ? 'Thư còn trống. Viết vài dòng đã nhé.' : 'Chưa có bản ghi nào.'
  else if (!day.value || day.value < min || day.value > max) error.value = 'Chọn ngày mở, từ ngày mai trở đi.'
  else sure.value?.open()
}
/** Ngày mở của lá vừa niêm phong xong, khi hộp thoại còn đang mở */
const over = ref(''), tin = useTemplateRef<InstanceType<typeof FilmTin>>('tin'), go = useTemplateRef<HTMLButtonElement>('go')
/** Bản ghi đã lên kho mà bước cuối hỏng thì lần sau chỉ làm lại bước cuối */
let done: { tape: Blob, day: string, id: string } | null = null
async function seal() {
  busy.value = true; error.value = ''
  try {
    const b = tape.value
    if (kind.value === 'text') { await $fetch('/api/letters', { method: 'POST', body: { kind: 'text', text: text.value, opensOn: day.value } }); text.value = kept.value = '' }
    else if (b) {
      if (done?.tape !== b || done.day !== day.value) {
        sent.value = 0
        const { id, url } = await $fetch<{ id: string, url: string }>('/api/letters', { method: 'POST', body: { kind: kind.value, mime: b.type, bytes: b.size, opensOn: day.value } })
        await put(url, b); done = { tape: b, day: day.value, id }
      }
      await $fetch(`/api/letters/${done.id}/seal`, { method: 'POST' })
      tape.value = null; done = null
    }
    await refresh()
    // Hộp thoại còn mở thì diễn cảnh đóng hộp ngay tại đó; đã đóng thì báo dưới lá thư
    if (sure.value?.shown()) over.value = day.value
    else told.value = `Đã niêm phong tới ${longDate(day.value)}.`
    day.value = ''
  }
  catch (e) { error.value = say(e); sure.value?.close() }
  finally { busy.value = false; sent.value = null }
}
// shortcut: tải một mạch, đứt mạng thì tải lại từ đầu; dùng luồng chia phần của ảnh khi cho thư dài hơn 5 phút
const put = (url: string, b: Blob) => new Promise<void>((yes, no) => {
  const x = new XMLHttpRequest()
  x.upload.onprogress = (e) => { sent.value = Math.floor(e.loaded / b.size * 100) }
  x.onload = () => x.status < 300 ? yes() : no(new Error('put')); x.onerror = () => no(new Error('put'))
  x.open('PUT', url); x.send(b)
})
const hold = (e: BeforeUnloadEvent) => { if (unsaved.value) e.preventDefault() }
onMounted(() => addEventListener('beforeunload', hold)); onBeforeUnmount(() => removeEventListener('beforeunload', hold))
onBeforeRouteLeave(async () => (!unsaved.value && !rec.value?.busy) || !!await asker.value?.ask(busy.value
  ? { title: 'Thư đang được cất', text: 'Rời trang lúc này thì lá thư chưa được niêm phong và bản ghi sẽ mất.', yes: 'Rời trang', no: 'Ở lại' }
  : { title: 'Rời trang này?', text: kind.value === 'text' ? 'Phần vừa viết chưa lưu nháp, rời trang là mất.' : 'Bản ghi chỉ nằm trên trang này, rời trang là mất.', yes: 'Rời trang', no: 'Ở lại' }))

/* Đọc thư */
const letter = ref<Letter | null>(null), trouble = ref(''), unseal = ref<'' | 'shut' | 'open'>(''), lid = useTemplateRef<InstanceType<typeof FilmTin>>('lid')
const top = useTemplateRef<HTMLElement>('top')
function away() { letter.value = null; unseal.value = ''; setTimeout(() => { if (document.activeElement === document.body) top.value?.focus() }, 60) } // nút Mở thư đã sang mục khác
async function read(l: LetterInfo) {
  trouble.value = ''
  try { letter.value = await $fetch<Letter>(`/api/letters/${l.id}`)
    if (!l.opened && !matchMedia('(prefers-reduced-motion: reduce)').matches) unseal.value = 'shut' // chỉ lần đầu mới gỡ băng
    page.value?.open(); void refresh(); void refreshMe()
    if (unseal.value) requestAnimationFrame(() => { if (unseal.value) unseal.value = 'open' })
  }
  catch (e) { trouble.value = say(e) }
}
</script>

<template>
  <main class="post">
    <nav aria-label="Trang" class="desk-only"><NuxtLink to="/" class="btn">Bàn sáng</NuxtLink><NuxtLink to="/kho" class="btn">Kho phim</NuxtLink></nav>
    <div class="mast"><h1 ref="top" tabindex="-1">Thư hẹn ngày</h1><a v-if="data?.items.length" href="#thu-moi" class="btn jump">Viết thư mới</a></div>
    <p v-if="lost" class="error" role="alert">{{ say(lost) }} <button type="button" class="btn" @click="refresh()">Tải lại</button></p>
    <p v-if="trouble" class="error" role="alert">{{ trouble }}</p>
    <div class="desk">
      <div>
        <section v-if="ready.length"><h2>Mở được rồi</h2><ul class="cans"><li v-for="l in ready" :key="l.id"><FilmCan :letter="l" :from="nameOf(l)"><button type="button" class="btn main" @click="read(l)">Mở thư</button></FilmCan></li></ul></section>
        <section v-if="sealed.length"><h2>Đang niêm phong</h2><ul class="cans"><li v-for="l in sealed" :key="l.id"><FilmCan :letter="l" :from="nameOf(l)" /></li></ul></section>
        <section v-if="opened.length"><h2>Đã mở</h2><ul class="read"><li v-for="l in opened" :key="l.id"><button type="button" @click="read(l)">Thư từ {{ nameOf(l) }}, mở được từ {{ longDate(l.opensOn) }}</button></li></ul></section>
        <p v-if="data && !data.items.length" class="none">Chưa có lá thư nào. Viết một lá cho hai đứa của năm sau, tới ngày mới mở được.</p>
      </div>
      <form id="thu-moi" class="write" @submit.prevent="ask">
        <h2>Thư mới</h2>
        <div class="kinds" role="group" aria-label="Cách làm thư"><button v-for="[k, n] in kinds" :key="k" type="button" class="btn" :aria-pressed="kind === k" :disabled="busy" @click="turn(k)">{{ n }}</button></div>
        <template v-if="kind === 'text'"><label for="letter">Lời nhắn</label><textarea id="letter" v-model="text" class="field pen" rows="8" maxlength="20000" /></template>
        <LetterRecorder v-else ref="rec" :key="kind" :locked="busy" v-model="tape" :kind="kind" />
        <label for="day">Mở vào ngày</label>
        <input id="day" v-model="day" class="field day" type="date" :min="min" :max="max">
        <p class="soft">Sau khi niêm phong, cả hai đều không xem được cho tới ngày mở.</p>
        <p v-if="error" class="error" role="alert">{{ error }}</p>
        <div class="acts"><button v-if="kind === 'text'" type="button" class="btn" :disabled="busy || !unsaved" @click="keepDraft">Lưu nháp</button><button class="btn main" :disabled="busy">Niêm phong thư</button></div>
        <p role="status" class="soft">{{ sent !== null ? `Đang cất bản ghi, ${sent}%. Giữ trang này mở.` : told }}</p>
      </form>
    </div>
    <SheetDialog ref="sure" :title="over ? 'Đã niêm phong' : 'Niêm phong lá thư này?'" @closed="over = ''">
      <div class="scene" @click="tin?.skip()"><FilmTin ref="tin" stage :opens-on="over || day" :shut="!!over" @settled="over && go?.focus()" /></div>
      <p v-if="over" role="status">Đã niêm phong tới {{ longDate(over) }}. Tới ngày đó, cả hai cùng mở được.</p>
      <p v-else>Thư sẽ đóng kín tới {{ longDate(day) }}. Trước ngày đó không ai xem, sửa hay mở sớm được, kể cả bạn.</p>
      <p v-if="sent !== null" class="soft">Đang cất bản ghi, {{ sent }}%. Giữ trang này mở.</p>
      <button v-if="over" ref="go" type="button" class="btn go" @click="sure?.close()">Xong</button>
      <button v-else type="button" class="btn main go" :disabled="busy" @click="seal">{{ busy ? 'Đang niêm phong' : 'Niêm phong thư' }}</button>
    </SheetDialog>
    <SheetDialog ref="page" :title="letter ? `Thư từ ${nameOf(letter)}` : 'Thư'" @closed="away">
      <div v-if="letter" class="letter" :class="{ unseal }" @click="lid?.skip()">
        <div v-if="unseal" class="scene"><FilmTin ref="lid" stage :opens-on="letter.opensOn" :shut="unseal === 'shut'" @settled="unseal = ''" /></div>
        <div class="inner">
        <p class="soft">Niêm phong ngày {{ longDate(letter.sealedOn) }}</p>
        <p v-if="letter.kind === 'text'" class="body">{{ letter.text }}</p>
        <audio v-else-if="letter.kind === 'audio'" :src="letter.url!" controls aria-label="Thư ghi âm" />
        <video v-else :src="letter.url!" controls playsinline aria-label="Thư quay video" />
        </div>
      </div>
    </SheetDialog>
    <AskDialog ref="asker" />
    <UploadGate ref="gate" /><UploadTray @see="navigateTo({ path: '/', query: { cuon: $event } })" />
    <PhoneNav @add="gate?.pick()" />
  </main>
</template>

<style scoped>
.post { min-height: 100dvh; background: var(--table-light), var(--glass); padding: calc(16px + env(safe-area-inset-top)) var(--gutter) calc(60px + var(--nav) + env(safe-area-inset-bottom)); }
nav:not(.phone-nav) { display: flex; gap: 8px; } .mast { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px 16px; margin: 28px 0 20px; } h1:focus { box-shadow: none; } .jump { display: none; } .write { scroll-margin-top: 16px; }
.scene { overflow: hidden; } .letter { position: relative; min-height: 216px; } .unseal .scene { position: absolute; inset: 0; } .unseal .inner { visibility: hidden; } .inner { animation: read 160ms ease-out; } @keyframes read { from { opacity: 0; } }
 h2 { font: var(--text-heading); letter-spacing: 0; margin-bottom: 16px; }
.desk { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 460px); gap: 40px 64px; align-items: start; }
section:not(.tray) { margin-bottom: 36px; } ul { list-style: none; padding: 0; margin: 0; } .cans { display: flex; flex-wrap: wrap; gap: 28px 20px; }
.read li { border-top: 1px solid var(--rule); } .read button { width: 100%; min-height: 48px; padding: 8px 0; border: 0; background: none; color: inherit; font: var(--text-body); text-align: left; text-decoration: underline; text-underline-offset: 4px; cursor: pointer; }
.none { max-width: 38ch; } .soft { color: var(--ink-soft); font: var(--text-small); margin-top: 10px; }
.kinds { display: flex; gap: 8px; margin-bottom: 16px; } .pen, .body { font: var(--text-note); } .pen { resize: vertical; } .day { max-width: 220px; }
.acts { display: flex; gap: 8px; margin-top: 16px; } .go { margin-top: 20px; } .body { white-space: pre-wrap; overflow-wrap: anywhere; margin-top: 16px; }
audio, video { width: 100%; margin-top: 16px; } video { max-height: 70dvh; background: #15110F; }
@media (max-width: 900px) { .jump { display: inline-flex; } .desk { grid-template-columns: minmax(0, 1fr); } }
</style>
