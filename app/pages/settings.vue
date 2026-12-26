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
const current = ref(''), next = ref(''), passBusy = ref(false), passTold = ref(''), passBad = ref(''), outBad = ref(''), outBusy = ref(false)
async function change() {
  passBusy.value = true; passTold.value = passBad.value = ''
  try { await $fetch('/api/auth/password', { method: 'POST', body: { current: current.value, password: next.value } }); current.value = next.value = ''; passTold.value = 'Đã đổi mật khẩu. Các thiết bị khác phải đăng nhập lại, máy này thì không.' }
  catch (e) { passBad.value = say(e) }
  finally { passBusy.value = false }
}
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
</script>

<template>
  <main class="set">
    <NuxtLink to="/" class="btn">Về bàn sáng</NuxtLink>
    <h1>Cài đặt</h1>
    <section>
      <h2>Hai người</h2>
      <template v-if="partner"><p>{{ me?.people?.map(p => p.name).join(' và ') }} đang giữ chung kho này.</p></template>
      <template v-else>
        <p>Hiện chỉ có mình bạn. Mời người ấy vào để cùng thêm ảnh và viết ghi chú.</p>
        <button v-if="!link" type="button" class="btn main" :disabled="busy" @click="invite">Tạo lời mời</button>
        <div v-else>
          <label for="link">Gửi đường dẫn này cho người ấy. Dùng được một lần, trong 7 ngày.</label>
          <div class="row"><input id="link" class="field" readonly :value="link" @focus="($event.target as HTMLInputElement).select()"><button type="button" class="btn" @click="copy">{{ copied ? 'Đã chép' : 'Chép đường dẫn' }}</button></div>
        </div>
      </template>
      <p v-if="error" class="error" role="alert">{{ error }}</p>
    </section>
    <form class="part" @submit.prevent="keepSince(since)">
      <h2>Ngày quen nhau</h2>
      <p id="since-why">Có ngày này thì Bàn sáng hiện hôm nay là ngày thứ mấy, tính ngày quen là ngày thứ 1. Hai người dùng chung, ai cũng sửa được. Để trống cũng được.</p>
      <label for="since">Ngày hai đứa quen nhau</label>
      <div class="row"><input id="since" v-model="since" class="field day" type="date" min="1900-01-01" :max="now" required aria-describedby="since-why"><button class="btn main" :disabled="sinceBusy">Lưu ngày</button><button v-if="me?.since" type="button" class="btn" :disabled="sinceBusy" @click="keepSince(null)">Bỏ ngày này</button></div>
      <p v-if="sinceBad" class="error" role="alert">{{ sinceBad }}</p>
      <p role="status">{{ sinceTold }}</p>
    </form>
    <section>
      <h2>Nhập từ Google Photos</h2>
      <p>Vào takeout.google.com, chọn riêng Google Photos rồi tải các tệp ZIP về. Chọn tất cả tệp ZIP cùng lúc, không cần giải nén. Ngày và nơi chụp lấy cả từ dữ liệu Google kèm theo. Đóng web giữa chừng thì chọn lại, tấm nào đã có sẽ tự được bỏ qua.</p>
      <div class="row"><button type="button" class="btn main" @click="gate?.pick()">Chọn tệp ZIP</button><button type="button" class="btn" @click="gate?.pickFolder()">Chọn thư mục</button></div>
    </section>
    <section v-if="useBad"><h2>Dung lượng</h2><p role="alert">Chưa đọc được dung lượng. {{ say(useBad) }}</p><button type="button" class="btn" @click="reuse()">Tải lại</button></section>
    <section v-else-if="!use"><h2>Dung lượng</h2><p role="status">Đang tính dung lượng.</p></section>
    <section v-else>
      <h2>Dung lượng</h2>
      <p>Bản gốc đang chiếm {{ sizeText(use.photo + use.video) }} trong {{ sizeText(use.limit) }}: ảnh {{ sizeText(use.photo) }}, video {{ sizeText(use.video) }}.</p>
      <div class="bar" role="img" :aria-label="`Đã dùng ${Math.round(full * 100)}%`"><i :style="{ width: `${Math.min(100, use.photo / use.limit * 100)}%` }" /><i class="v" :style="{ width: `${Math.min(100, use.video / use.limit * 100)}%` }" /></div>
      <p v-if="full >= .8" class="error" role="alert">Kho đã đầy {{ Math.round(full * 100) }}%. Nâng dung lượng, hoặc dọn bớt thùng rác.</p>
      <template v-if="use.years.length || use.letters.opened || use.letters.unopened">
        <h3>Tải toàn bộ kho về máy</h3>
        <p>{{ use.years.length ? 'Ảnh và video: mỗi năm một tệp ZIP, xếp theo tháng, gồm bản gốc và ghi chú. ' : '' }}Thư nằm ở gói riêng, chỉ có những lá chính bạn đã mở. Tải xong hãy mở thử trước khi cất.</p>
        <ul class="lines"><li v-for="y in use.years" :key="y.year ?? 0"><span>{{ y.year ?? 'Chưa rõ ngày' }}<small>{{ y.total }} tấm, {{ sizeText(y.bytes) }}</small></span><a class="btn" :href="`/api/export/${y.year ?? 'chua-ro-ngay'}`" download>Tải {{ y.year ? `năm ${y.year}` : 'phần này' }}</a></li>
          <li v-if="use.letters.opened || use.letters.unopened"><span>Thư hẹn ngày<small>{{ [`${use.letters.opened} lá bạn đã mở`, use.letters.unopened && `${use.letters.unopened} lá tới ngày mà bạn chưa mở, mở rồi mới có trong gói`].filter(Boolean).join(', ') }}</small></span><a v-if="use.letters.opened" class="btn" href="/api/export/thu" download>Tải thư</a><NuxtLink v-else to="/thu" class="btn">Tới hộp thư</NuxtLink></li></ul>
      </template>
    </section>
    <section>
      <h2>Link đang chia sẻ</h2>
      <template v-if="linksBad"><p role="alert">Chưa đọc được danh sách link. {{ say(linksBad) }}</p><button type="button" class="btn" @click="relink()">Tải lại</button></template>
      <p v-else-if="!links?.length">Chưa có link nào. Trong Kho phim, chọn vài tấm rồi bấm Chia sẻ.</p>
      <ul v-else class="lines"><li v-for="l in links" :key="l.id"><span>{{ l.title }}<small>{{ l.total }} tấm, còn {{ l.days }} ngày</small></span><button type="button" class="btn" :aria-label="`Thu hồi link ${l.title}`" @click="revoke(l.id)">Thu hồi</button></li></ul>
      <p v-if="trouble" class="error" role="alert">{{ trouble }}</p>
    </section>
    <section>
      <h2>Những tấm không gợi lại</h2>
      <p>{{ hush?.total ? `Có ${hush.total} tấm không được gợi lại, với cả hai người.` : hush ? 'Chưa có tấm nào. Mọi ảnh đều có thể được gợi lại đúng ngày này năm sau.' : 'Tấm nào hai đứa không muốn gặp lại bất chợt thì nằm ở đây.' }}</p>
      <NuxtLink to="/khong-goi-lai" class="btn">Xem những tấm này</NuxtLink>
    </section>
    <section>
      <h2>Ánh sáng</h2>
      <p>{{ theme === 'dark' ? 'Đang ở phòng tối, dịu mắt buổi đêm.' : 'Đèn bàn đang bật.' }}</p>
      <button type="button" class="btn" @click="toggle">{{ theme === 'dark' ? 'Bật đèn bàn' : 'Vào phòng tối' }}</button>
    </section>
    <section>
      <h2>Âm thanh</h2>
      <p>{{ loud ? 'Đang bật trên máy này: tiếng phim chạm kính, công tắc đèn, nắp hộp và băng dán.' : 'Đang tắt trên máy này. Bật lên để nghe tiếng phim chạm kính khi đổi ngày, đóng hộp thư.' }}</p>
      <button type="button" class="btn" :aria-pressed="loud" @click="setSound">Âm thanh: {{ loud ? 'bật' : 'tắt' }}</button>
    </section>
    <section>
      <h2>Tài khoản</h2>
      <p>{{ me?.email }}</p>
      <button type="button" class="btn" @click="out">Đăng xuất</button>
    </section>
    <form class="part" @submit.prevent="change">
      <h2>Đổi mật khẩu</h2>
      <p>Đổi xong, các thiết bị khác phải đăng nhập lại.</p>
      <input type="text" autocomplete="username" :value="me?.email" hidden>
      <PassField id="current" v-model="current" label="Mật khẩu hiện tại" />
      <PassField id="next" v-model="next" label="Mật khẩu mới" fresh />
      <p v-if="passBad" class="error" role="alert">{{ passBad }}</p>
      <button class="btn main keep" :disabled="passBusy">{{ passBusy ? 'Đợi một chút' : 'Đổi mật khẩu' }}</button>
      <p role="status">{{ passTold }}</p>
    </form>
    <section>
      <h2>Đăng xuất mọi thiết bị</h2>
      <p>Dùng khi mất máy, hoặc quên đăng xuất ở máy lạ. Ảnh cất trên máy này sẽ được dọn. Máy khác bị chặn từ lần kế tiếp nó hỏi máy chủ; ảnh đã mở hoặc đã cất sẵn trên máy đó thì web không xóa từ xa được.</p>
      <button type="button" class="btn" :disabled="outBusy" @click="outAll">Đăng xuất mọi thiết bị</button>
      <p v-if="outBad" class="error" role="alert">{{ outBad }}</p>
    </section>
    <AskDialog ref="asker" />
    <UploadGate ref="gate" /><UploadTray @see="navigateTo({ path: '/', query: { cuon: $event } })" />
    <PhoneNav @add="gate?.pick()" />
  </main>
</template>

<style scoped>
.set { min-height: 100dvh; background: var(--table-light), var(--glass); padding: calc(16px + env(safe-area-inset-top)) var(--gutter) calc(60px + var(--nav)); }
h1 { margin: 32px 0 8px; } :is(section:not(.tray), .part) { max-width: 640px; padding: 24px 0; border-top: 1px solid var(--rule); } h1 + :is(section:not(.tray), .part) { border: 0; }
h2 { font: var(--text-heading); letter-spacing: 0; } :is(section:not(.tray), .part) p { margin: 6px 0 16px; overflow-wrap: anywhere; }
.lines { list-style: none; padding: 0; } .lines li { display: flex; justify-content: space-between; align-items: center; gap: 12px; padding: 8px 0; border-top: 1px solid var(--rule); } .lines span { overflow-wrap: anywhere; } .lines small { display: block; font: var(--text-small); color: var(--ink-soft); } h3 { font: var(--text-label); margin-top: 20px; }
.bar { display: flex; height: 14px; background: var(--glass-dim); border: 1px solid var(--rule-control); } .bar i { background: var(--ink); } .bar .v { background: var(--wax); }
.keep { margin-top: 16px; } .row { display: flex; gap: 8px; flex-wrap: wrap; } .row .field { flex: 1 1 240px; } .row .day { flex: 0 1 220px; }
</style>
