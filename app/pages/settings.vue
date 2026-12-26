<script setup lang="ts">
import type { AskDialog, UploadGate } from '#components'
import type { ShareInfo, Usage } from '#shared/types/api'

useHead({ title: 'Cài đặt' })
const { theme, toggle } = useLight()
const me = useMe(), up = useUploads()
const link = ref(''), error = ref(''), copied = ref(false), busy = ref(false)
const partner = computed(() => me.value?.people?.find(p => p.slot !== me.value?.slot))
const gate = useTemplateRef<InstanceType<typeof UploadGate>>('gate')
const loud = ref(false)
onMounted(() => { loud.value = soundOn() })
function setSound() {
  loud.value = !loud.value
  try { localStorage.setItem('sound', loud.value ? '1' : '0') } catch { /* chế độ riêng tư */ }
  sound('glass')
}
const since = ref(me.value?.since ?? ''), sinceBusy = ref(false), sinceTold = ref(''), sinceBad = ref('')
const now = new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10)
async function keepSince(v: string | null) {
  sinceBusy.value = true; sinceTold.value = sinceBad.value = ''
  try {
    await $fetch('/api/together', { method: 'PUT', body: { since: v } }); await refreshMe()
    since.value = v ?? ''; sinceTold.value = v ? `Đã lưu. Bàn sáng sẽ đếm từ ${longDate(v)}.` : 'Đã bỏ. Bàn sáng không còn đếm ngày.'
  }
  catch (e) { sinceBad.value = say(e) }
  finally { sinceBusy.value = false }
}
const api = useApi(), asker = useTemplateRef<InstanceType<typeof AskDialog>>('asker')
const { data: use, error: useBad, refresh: reuse } = useAsyncData('usage', () => api<Usage>('/api/export'), { lazy: true, server: false }), { data: links, error: linksBad, refresh: relink } = await useAsyncData('shares', () => api<ShareInfo[]>('/api/shares'))
const { data: hush } = useAsyncData('hush', () => api<{ total: number }>('/api/memories', { query: { hidden: 1, size: 1 } }), { lazy: true, server: false })
const full = computed(() => use.value ? (use.value.photo + use.value.video) / use.value.limit : 0), trouble = ref('')
watch(up.active, (n) => { if (!n) void reuse() })
async function revoke(id: string) { trouble.value = ''; try { await $fetch(`/api/shares/${id}`, { method: 'DELETE' }) } catch (e) { trouble.value = say(e) } await relink() }
async function invite() {
  busy.value = true; error.value = ''
  try { link.value = `${location.origin}/invite#${(await $fetch<{ token: string }>('/api/invite', { method: 'POST', body: {} })).token}` }
  catch (e) { error.value = say(e) }
  finally { busy.value = false }
}
async function copy() { try { await navigator.clipboard.writeText(link.value); copied.value = true } catch { error.value = 'Máy không cho chép tự động. Bôi đen đường dẫn rồi chép tay.' } }
const canSend = ref(false); onMounted(() => { canSend.value = !!navigator.share })
async function send() { try { await navigator.share({ title: 'Lời mời vào kho kỷ niệm', url: link.value }) } catch (e) { if ((e as Error).name !== 'AbortError') error.value = 'Máy chưa gửi được. Chép đường dẫn rồi gửi tay nhé.' } }
const changing = ref(false), current = ref(''), next = ref(''), passBusy = ref(false), passTold = ref(''), passBad = ref(''), outBad = ref(''), outBusy = ref(false)
async function change() {
  passBusy.value = true; passTold.value = passBad.value = ''
  try { await $fetch('/api/auth/password', { method: 'POST', body: { current: current.value, password: next.value } }); current.value = next.value = ''; void folded(); passTold.value = 'Đã đổi mật khẩu. Các thiết bị khác phải đăng nhập lại, máy này thì không.' }
  catch (e) { passBad.value = say(e) }
  finally { passBusy.value = false }
}
async function startChange() { changing.value = true; passTold.value = passBad.value = ''; await nextTick(); document.getElementById('current')?.focus() }
/** Form gập lại thì tiêu điểm về nút đã mở nó, không rơi về đầu trang */
async function folded() { changing.value = false; await nextTick(); document.getElementById('open-pass')?.focus() }
function stopChange() { current.value = next.value = passBad.value = ''; void folded() }
async function outAll() {
  outBad.value = ''
  const left = up.active.value ? ` Còn ${up.active.value} tấm chưa gửi xong ở máy này, phải chọn lại.` : ''
  if (!await asker.value?.ask({ title: 'Đăng xuất mọi thiết bị?', text: `Máy này và mọi máy khác đang dùng tài khoản của bạn đều phải đăng nhập lại.${left}`, yes: 'Đăng xuất mọi thiết bị', no: 'Ở lại' })) return
  outBusy.value = true
  try { await $fetch('/api/auth/logout-all', { method: 'POST', body: {} }) }
  catch (e) { outBad.value = codeOf(e) === 'signed_out' ? 'Máy này đã bị đăng xuất từ trước, nên chưa đăng xuất được máy nào khác. Hãy đăng nhập lại rồi bấm lần nữa.' : say(e); outBusy.value = false; return }
  await up.stopAll()
  location.assign('/login')
}
async function out() {
  if (up.active.value && !await asker.value?.ask({ title: 'Đăng xuất khi chưa gửi xong?', text: `Còn ${up.active.value} tấm chưa gửi xong. Đăng xuất thì phải chọn lại các tấm này.`, yes: 'Đăng xuất', no: 'Ở lại' })) return
  await up.stopAll()
  await $fetch('/api/auth/logout', { method: 'POST', body: {} }).catch(() => {})
  location.assign('/login') // tải lại hẳn để không còn dữ liệu cũ trong bộ nhớ
}

/* Danh mục: đánh dấu nhóm đang xem */
const groups = [['hai-nguoi', 'Hai người'], ['anh-va-du-lieu', 'Ảnh và dữ liệu'], ['hien-thi', 'Hiển thị và âm thanh'], ['tai-khoan', 'Tài khoản và bảo mật']] as const
const here = ref<string>(groups[0][0])
let frame = 0, moved = false, asked = ''
function follow() {
  if (!frame) frame = requestAnimationFrame(() => {
    frame = 0
    const end = scrollY + innerHeight >= document.documentElement.scrollHeight - 4
    here.value = end && scrollY > 0 ? asked || groups.at(-1)![0] : groups.findLast(([id]) => document.getElementById(id)!.getBoundingClientRect().top < innerHeight * .35)?.[0] ?? groups[0][0]
  })
}
/** Tự cuộn thì thôi giữ nhóm vừa chọn: nhóm gần cuối trang không cuộn lên tận mép trên được */
const touch = () => { moved = true; asked = '' }
const aim = () => { asked = groups.find(([id]) => `#${id}` === location.hash)?.[0] ?? ''; follow() }
const choose = (id: string) => { asked = id; follow() }
onMounted(() => { addEventListener('scroll', follow, { passive: true }); for (const e of ['wheel', 'touchmove', 'keydown'] as const) addEventListener(e, touch, { passive: true }); addEventListener('hashchange', aim); aim() })
onBeforeUnmount(() => { removeEventListener('scroll', follow); cancelAnimationFrame(frame); for (const e of ['wheel', 'touchmove', 'keydown'] as const) removeEventListener(e, touch); removeEventListener('hashchange', aim) })
// Phần dung lượng tới sau làm trang dài ra: mở bằng link tới một nhóm thì đứng lại đúng nhóm đó
watch([use, useBad, hush], async () => { if (moved || !location.hash) return; await nextTick(); document.getElementById(location.hash.slice(1))?.scrollIntoView({ behavior: 'instant' }) })
</script>

<template>
  <main class="set page">
    <h1>Cài đặt</h1>
    <div class="halves">
      <nav class="toc" aria-label="Các nhóm cài đặt"><a v-for="[id, name] in groups" :key="id" :href="`#${id}`" @click="choose(id)" :aria-current="here === id ? 'true' : undefined">{{ name }}</a></nav>
      <div>
        <section id="hai-nguoi" class="group" aria-labelledby="h-hai-nguoi">
          <h2 id="h-hai-nguoi">Hai người</h2>
          <div class="item">
            <h3>Kho chung</h3>
            <p v-if="partner">{{ me?.people?.map(p => p.name).join(' và ') }} đang giữ chung kho này.</p>
            <template v-else>
              <p>Hiện chỉ có mình bạn. Mời người ấy vào để cùng thêm ảnh và viết ghi chú.</p>
              <button v-if="!link" type="button" class="btn main" :disabled="busy" @click="invite">Tạo lời mời</button>
              <div v-else class="full">
                <label for="link">Gửi đường dẫn này cho người ấy. Dùng được một lần, trong 7 ngày.</label>
                <div class="row"><input id="link" class="field" readonly :value="link" @focus="($event.target as HTMLInputElement).select()"><button v-if="canSend" type="button" class="btn main" @click="send">Gửi lời mời</button><button type="button" class="btn" @click="copy">{{ copied ? 'Đã chép' : 'Chép đường dẫn' }}</button></div>
              </div>
            </template>
            <p v-if="error" class="error full" role="alert">{{ error }}</p>
          </div>
          <form class="item" @submit.prevent="keepSince(since)">
            <h3>Ngày quen nhau</h3>
            <p id="since-why">Có ngày này thì Bàn sáng hiện hôm nay là ngày thứ mấy, tính ngày quen là ngày thứ 1. Hai người dùng chung, ai cũng sửa được. Để trống cũng được.</p>
            <div class="full">
              <label for="since">Ngày hai đứa quen nhau</label>
              <div class="row"><input id="since" v-model="since" class="field day" type="date" min="1900-01-01" :max="now" required aria-describedby="since-read since-why"><button class="btn" :disabled="sinceBusy">Lưu ngày</button><button v-if="me?.since" type="button" class="link" :disabled="sinceBusy" @click="keepSince(null)">Bỏ ngày này</button></div>
              <p id="since-read" class="read-day">{{ since ? `Tức là ${longDate(since)}` : '' }}</p>
              <p v-if="sinceBad" class="error" role="alert">{{ sinceBad }}</p>
              <p role="status" class="told">{{ sinceTold }}</p>
            </div>
          </form>
        </section>

        <section id="anh-va-du-lieu" class="group" aria-labelledby="h-anh">
          <h2 id="h-anh">Ảnh và dữ liệu</h2>
          <div class="item">
            <h3>Nhập từ Google Photos</h3>
            <p>Vào takeout.google.com, chọn riêng Google Photos rồi tải các tệp ZIP về. Chọn tất cả tệp ZIP cùng lúc, không cần giải nén. Ngày và nơi chụp lấy cả từ dữ liệu Google kèm theo. Đóng web giữa chừng thì chọn lại, tấm nào đã có sẽ tự được bỏ qua.</p>
            <div class="row"><button type="button" class="btn" @click="gate?.pick()">Chọn tệp ZIP</button><button type="button" class="btn" @click="gate?.pickFolder()">Chọn thư mục</button></div>
          </div>
          <div class="item">
            <h3>Dung lượng</h3>
            <template v-if="useBad"><p role="alert">Chưa đọc được dung lượng. {{ say(useBad) }}</p><button type="button" class="btn" @click="reuse()">Tải lại</button></template>
            <p v-else-if="!use" role="status">Đang tính dung lượng.</p>
            <template v-else>
              <p>Bản gốc đang chiếm {{ sizeText(use.photo + use.video) }} trong {{ sizeText(use.limit) }}: ảnh {{ sizeText(use.photo) }}, video {{ sizeText(use.video) }}.</p>
              <div class="full">
                <div class="bar" role="img" :aria-label="`Đã dùng ${Math.round(full * 100)}%`"><i :style="{ width: `${Math.min(100, use.photo / use.limit * 100)}%` }" /><i class="v" :style="{ width: `${Math.min(100, use.video / use.limit * 100)}%` }" /></div>
                <p v-if="full >= .8" class="error" role="alert">Kho đã đầy {{ Math.round(full * 100) }}%. Nâng dung lượng, hoặc dọn bớt thùng rác.</p>
              </div>
            </template>
          </div>
          <div v-if="use && (use.years.length || use.letters.opened || use.letters.unopened)" class="item">
            <h3>Tải toàn bộ kho về máy</h3>
            <p>{{ use.years.length ? 'Ảnh và video: mỗi năm một tệp ZIP, xếp theo tháng, gồm bản gốc và ghi chú. ' : '' }}Thư nằm ở gói riêng, chỉ có những lá chính bạn đã mở. Tải xong hãy mở thử trước khi cất.</p>
            <ul class="lines full"><li v-for="y in use.years" :key="y.year ?? 0"><span>{{ y.year ?? 'Chưa rõ ngày' }}<small>{{ y.total }} tấm, {{ sizeText(y.bytes) }}</small></span><a class="btn" :href="`/api/export/${y.year ?? 'chua-ro-ngay'}`" download>Tải {{ y.year ? `năm ${y.year}` : 'phần này' }}</a></li>
              <li v-if="use.letters.opened || use.letters.unopened"><span>Thư hẹn ngày<small>{{ [`${use.letters.opened} lá bạn đã mở`, use.letters.unopened && `${use.letters.unopened} lá tới ngày mà bạn chưa mở, mở rồi mới có trong gói`].filter(Boolean).join(', ') }}</small></span><a v-if="use.letters.opened" class="btn" href="/api/export/thu" download>Tải thư</a><NuxtLink v-else to="/thu" class="btn">Tới hộp thư</NuxtLink></li></ul>
          </div>
          <div class="item">
            <h3>Link đang chia sẻ</h3>
            <template v-if="linksBad"><p role="alert">Chưa đọc được danh sách link. {{ say(linksBad) }}</p><button type="button" class="btn" @click="relink()">Tải lại</button></template>
            <p v-else-if="!links?.length">Chưa có link nào. Trong Kho phim, chọn vài tấm rồi bấm Chia sẻ.</p>
            <ul v-else class="lines full"><li v-for="l in links" :key="l.id"><span>{{ l.title }}<small>{{ l.total }} tấm, còn {{ l.days }} ngày</small></span><button type="button" class="btn" :aria-label="`Thu hồi link ${l.title}`" @click="revoke(l.id)">Thu hồi</button></li></ul>
            <p v-if="trouble" class="error full" role="alert">{{ trouble }}</p>
          </div>
          <div class="item">
            <h3>Những tấm không gợi lại</h3>
            <p>{{ hush?.total ? `Có ${hush.total} tấm không được gợi lại, với cả hai người.` : hush ? 'Chưa có tấm nào. Mọi ảnh đều có thể được gợi lại đúng ngày này năm sau.' : 'Tấm nào hai đứa không muốn gặp lại bất chợt thì nằm ở đây.' }}</p>
            <NuxtLink to="/khong-goi-lai" class="btn">Xem những tấm này</NuxtLink>
          </div>
        </section>

        <section id="hien-thi" class="group" aria-labelledby="h-hien-thi">
          <h2 id="h-hien-thi">Hiển thị và âm thanh</h2>
          <div class="item">
            <h3>Ánh sáng</h3>
            <p>{{ theme === 'dark' ? 'Đang ở phòng tối, dịu mắt buổi đêm.' : 'Đèn bàn đang bật.' }}</p>
            <button type="button" class="btn" @click="toggle">{{ theme === 'dark' ? 'Bật đèn bàn' : 'Vào phòng tối' }}</button>
          </div>
          <div class="item">
            <h3>Âm thanh</h3>
            <p>{{ loud ? 'Đang bật trên máy này: tiếng phim chạm kính, công tắc đèn, nắp hộp và băng dán.' : 'Đang tắt trên máy này. Bật lên để nghe tiếng phim chạm kính khi đổi ngày, đóng hộp thư.' }}</p>
            <button type="button" class="btn" :aria-pressed="loud" @click="setSound">Âm thanh: {{ loud ? 'bật' : 'tắt' }}</button>
          </div>
        </section>

        <section id="tai-khoan" class="group" aria-labelledby="h-tai-khoan">
          <h2 id="h-tai-khoan">Tài khoản và bảo mật</h2>
          <div class="item">
            <h3>Đang đăng nhập</h3>
            <p>{{ me?.email }}</p>
            <button type="button" class="btn" @click="out">Đăng xuất</button>
          </div>
          <div class="item">
            <h3>Mật khẩu</h3>
            <p>Đổi xong, các thiết bị khác phải đăng nhập lại.</p>
            <button v-if="!changing" id="open-pass" type="button" class="btn" @click="startChange">Đổi mật khẩu</button>
            <form v-else class="full secret" @submit.prevent="change">
              <input type="text" autocomplete="username" :value="me?.email" hidden>
              <PassField id="current" v-model="current" label="Mật khẩu hiện tại" />
              <PassField id="next" v-model="next" label="Mật khẩu mới" fresh />
              <p v-if="passBad" class="error" role="alert">{{ passBad }}</p>
              <div class="row keep"><button class="btn" :disabled="passBusy">{{ passBusy ? 'Đợi một chút' : 'Lưu mật khẩu mới' }}</button><button type="button" class="btn" :disabled="passBusy" @click="stopChange">Thôi, không đổi</button></div>
            </form>
            <p role="status" class="told full">{{ passTold }}</p>
          </div>
          <div class="item">
            <h3>Đăng xuất mọi thiết bị</h3>
            <p>Dùng khi mất máy, hoặc quên đăng xuất ở máy lạ. Ảnh cất trên máy này sẽ được dọn. Máy khác bị chặn từ lần kế tiếp nó hỏi máy chủ; ảnh đã mở hoặc đã cất sẵn trên máy đó thì web không xóa từ xa được.</p>
            <button type="button" class="btn" :disabled="outBusy" @click="outAll">Đăng xuất mọi thiết bị</button>
            <p v-if="outBad" class="error full" role="alert">{{ outBad }}</p>
          </div>
        </section>
      </div>
    </div>
    <AskDialog ref="asker" />
    <UploadGate ref="gate" /><UploadTray @see="navigateTo({ path: '/', query: { cuon: $event } })" />
    <MainNav @add="gate?.pick()" />
  </main>
</template>

<style scoped>
.set { background: var(--table-light), var(--glass); }
h1 { margin-bottom: 20px; }
.halves { display: grid; grid-template-columns: 220px minmax(0, 860px); gap: clamp(32px, 6vw, 96px); align-items: start; }
.toc { position: sticky; top: calc(24px + var(--bar)); display: grid; }
.toc a { display: flex; align-items: center; min-height: 44px; padding: 0 14px; border-left: 3px solid var(--rule); font: var(--text-label); } .toc a[aria-current] { border-color: var(--ink); background: var(--ink); color: var(--glass); }
.group { scroll-margin-top: calc(24px + var(--bar)); margin-bottom: 52px; } .group:last-child { margin-bottom: 0; }
h2 { font: var(--text-heading); font-size: 1.5rem; letter-spacing: 0; padding-bottom: 12px; border-bottom: 2px solid var(--ink); } h3 { font: var(--text-heading); font-size: 1.0625rem; }
/* Lời giải thích bên trái, việc làm được bên phải */
.item { display: grid; grid-template-columns: minmax(0, 1fr) auto; column-gap: 40px; align-items: start; padding: 20px 0; border-bottom: 1px solid var(--rule); }
.item > * { grid-column: 1; } .item > :is(.btn, .row) { grid-column: 2; grid-row: 1 / span 2; align-self: center; } .item > .full { grid-column: 1 / -1; }
.item p { max-width: 62ch; overflow-wrap: anywhere; } .item > p { margin-top: 4px; color: var(--ink-soft); } .item > .error { color: inherit; } .told:empty { display: none; } .told { margin-top: 12px; } .item > .told { color: inherit; }
.lines { list-style: none; padding: 0; margin-top: 12px; } .lines li { display: flex; justify-content: space-between; align-items: center; gap: 12px; padding: 8px 0; border-top: 1px solid var(--rule); } .lines span { overflow-wrap: anywhere; } .lines small { display: block; font: var(--text-small); color: var(--ink-soft); }
.bar { display: flex; height: 14px; margin-top: 14px; background: var(--glass-dim); border: 1px solid var(--rule-control); } .bar i { background: var(--ink); } .bar .v { background: var(--ink-soft); }
.read-day { margin-top: 8px; font: var(--text-label); } .read-day:empty { display: none; } .row .link { margin-left: 8px; }
.secret { max-width: 460px; } .keep { margin-top: 16px; } .row { display: flex; gap: 8px; flex-wrap: wrap; } .row .field { flex: 1 1 240px; } .row .day { flex: 0 1 220px; }
@media (max-width: 1023px) {
  .halves { grid-template-columns: minmax(0, 1fr); gap: 28px; }
  .toc { position: static; grid-template-columns: 1fr 1fr; gap: 0 12px; } .toc a, .toc a[aria-current] { padding: 0; border: 0; border-bottom: 1px solid var(--rule-control); background: none; color: inherit; }
}
@media (max-width: 760px) { .row .link { margin-left: 0; } .item { grid-template-columns: minmax(0, 1fr); } .item > :is(.btn, .row) { grid-column: 1; grid-row: auto; justify-self: start; margin-top: 14px; } }
</style>
