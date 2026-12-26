<script setup lang="ts">
const emit = defineEmits<{ see: [reelId: string] }>()
const up = useUploads(), { jobs, active, keepAwake, paused, reading, skipped } = up, me = useMe()
/** Những tấm vừa thêm xong, có thể cất tới sáng mai */
const fresh = computed(() => jobs.value.filter(j => j.state === 'done' && j.id).map(j => j.id!)), busy = ref(false), oops = ref('')
async function hold() {
  busy.value = true; oops.value = ''
  try { await $fetch('/api/rolls', { method: 'POST', body: { ids: fresh.value.slice(0, 5000) } }); up.clear(); up.arrivals.value++; if (!['/', '/kho'].includes(useRoute().path)) await navigateTo('/') }
  catch (e) { oops.value = say(e) }
  finally { busy.value = false }
}
const small = ref(false), onlyBad = ref(false), SHOWN = 120
const touch = ref(false)
onMounted(() => { touch.value = matchMedia('(pointer: coarse)').matches })

/* Điện thoại thu khay ngay từ đầu, máy tính thu khi xong, để không che những tấm vừa thêm */
watch(active, (n, was) => { if (n && !was) { small.value = innerWidth < 760; onlyBad.value = false } else if (!n && was) small.value = true })
const count = (s: JobState) => jobs.value.filter(j => j.state === s).length
const total = computed(() => { const l = jobs.value.filter(j => j.state !== 'failed'); return l.length ? Math.floor(l.reduce((a, j) => a + percent(j) * j.size, 0) / l.reduce((a, j) => a + j.size, 0)) : 0 })
const title = computed(() => {
  if (reading.value) return 'Đang đọc danh sách tệp'
  if (active.value && paused.value) return `Đang tạm dừng, còn ${active.value} tấm`
  if (active.value) return `Đang tráng ${active.value} tấm, ${total.value}%`
  const done = count('done'), dup = count('duplicate'), bad = count('failed')
  return [done && `Đã thêm ${done} tấm`, dup && `${dup} tấm có sẵn nên bỏ qua`, bad && `${bad} tấm chưa thêm được`, skipped.value && `${skipped.value} tệp khác không phải ảnh, video`].filter(Boolean).join('. ')
})
/** Tấm lỗi lên đầu, rồi đang tải, rồi đang chờ, xong thì xuống cuối */
const order: Record<JobState, number> = { failed: 0, offline: 1, sending: 1, developing: 1, waiting: 2, duplicate: 3, done: 4 }
const sorted = computed(() => onlyBad.value && count('failed') ? jobs.value.filter(j => j.state === 'failed') : [...jobs.value].sort((a, b) => order[a.state] - order[b.state]))
/** Ảnh chụp nhiều dịp nằm ở nhiều cuộn, mà bàn chỉ bày một cuộn: nói rõ để khỏi tưởng mất ảnh */
const reels = computed(() => new Set(jobs.value.filter(j => j.state === 'done' && j.reelId).map(j => j.reelId)).size)
const lastReel = computed(() => jobs.value.findLast(j => j.reelId)?.reelId)
const status = (j: Job) => ({
  waiting: 'Đang chờ', sending: `Đang gửi, ${percent(j)}%`, offline: `Mất mạng ở ${percent(j)}%. Có mạng sẽ gửi tiếp.`,
  developing: 'Đã gửi 100%. Đang tráng.', done: 'Đã vào kho', duplicate: 'Đã có trong kho nên bỏ qua', failed: j.error ?? '',
})[j.state]
</script>

<template>
  <section v-if="jobs.length || reading || skipped" class="tray" :class="{ small }" aria-label="Khay tráng phim">
    <header>
      <h2 role="status">{{ title }}</h2>
      <button type="button" class="btn" :aria-expanded="!small" @click="small = !small">{{ small ? 'Mở khay' : 'Thu gọn' }}</button>
    </header>
    <template v-if="!small">
      <p v-if="active && touch" class="awake">{{ keepAwake ? 'Máy đang được giữ sáng cho tới khi xong.' : 'Giữ màn hình mở để ảnh gửi xong nhanh hơn. Tắt giữa chừng thì lần sau gửi tiếp.' }}</p>
      <div v-if="active || count('failed')" class="tools">
        <button v-if="active" type="button" class="btn dark" @click="paused ? up.resume() : up.pause()">{{ paused ? 'Tải tiếp' : 'Tạm dừng' }}</button>
        <button v-if="count('failed') && jobs.length > 1" type="button" class="btn dark" :aria-pressed="onlyBad" @click="onlyBad = !onlyBad">Chỉ xem {{ count('failed') }} tấm lỗi</button>
        <button v-if="jobs.filter(j => j.state === 'failed' && j.canRetry).length > 1" type="button" class="btn dark" @click="up.retryAll()">Thử lại tất cả</button>
      </div>
      <ul>
        <li v-for="j in sorted.slice(0, SHOWN)" :key="j.key">
          <DevelopFrame :job="j" class="frame" />
          <div class="what"><strong>{{ j.name }}</strong><span>{{ status(j) }}</span></div>
          <button v-if="j.state === 'failed' && j.canRetry" type="button" class="btn dark" @click="up.retry(j)">Thử lại</button>
          <button v-if="!['done', 'duplicate', 'developing'].includes(j.state)" type="button" class="btn dark" :aria-label="`Bỏ ${j.name}`" @click="up.drop(j)">Bỏ</button>
        </li>
      </ul>
      <p v-if="sorted.length > SHOWN" class="awake">Và {{ sorted.length - SHOWN }} tấm nữa trong hàng.</p>
    </template>
      <p v-if="!active && !reading && count('done') && me?.people?.length === 1" class="awake">Kho này mới có mình bạn. <NuxtLink to="/settings">Mời người ấy vào cùng</NuxtLink></p>
      <p v-if="!active && !reading && reels > 1" class="awake">Ảnh được xếp vào {{ reels }} cuộn theo ngày chụp. <NuxtLink to="/kho">Xem đủ trong Kho phim</NuxtLink></p>
      <p v-if="oops" class="awake" role="alert">{{ oops }}</p>
      <footer v-if="!active && !reading">
        <button v-if="small && count('failed')" type="button" class="btn dark" @click="small = false; onlyBad = true">Xem tấm lỗi</button>
        <button v-if="lastReel" type="button" class="btn dark" @click="emit('see', lastReel); up.clear()">Xem ngay</button>
        <button v-if="fresh.length" type="button" class="btn dark" :disabled="busy" @click="hold">Để sáng mai {{ (me?.people?.length ?? 0) > 1 ? 'cùng ' : '' }}xem</button>
        <button type="button" class="btn dark" @click="up.clear()">Dọn khay</button>
      </footer>
  </section>
</template>

<style scoped>
.tray { position: fixed; right: max(var(--gutter), env(safe-area-inset-right)); bottom: calc(84px + var(--nav) + env(safe-area-inset-bottom)); width: min(440px, calc(100vw - 24px)); max-height: min(560px, calc(100dvh - 180px)); display: flex; flex-direction: column; background: var(--film); color: #F4EDE6; z-index: var(--z-sheet); box-shadow: var(--lift-2); }
header .btn { flex: none; } header { display: flex; gap: 12px; align-items: center; justify-content: space-between; padding: 10px 10px 10px 16px; }
h2 { font: var(--text-label); letter-spacing: 0; font-variant-numeric: tabular-nums; }
.btn { background: none; color: inherit; border-color: #8d8078; padding: 0 12px; } .btn:active { background: #2c2521; }
.btn:focus-visible { box-shadow: 0 0 0 2px var(--film), 0 0 0 4px #fff; }
.tools { display: flex; flex-wrap: wrap; gap: 8px; padding: 0 16px 10px; } .btn[aria-pressed="true"] { background: #F4EDE6; color: #15110F; }
.awake { font: var(--text-small); padding: 0 16px 10px; color: #cfc4bb; }
.awake a { display: inline-block; padding: 12px 0; color: #F4EDE6; text-decoration: underline; text-underline-offset: 4px; }
ul { overflow-y: auto; overscroll-behavior: contain; padding: 0 16px; border-top: 1px solid #3a322d; }
li { display: flex; align-items: center; gap: 10px; padding: 8px 0; content-visibility: auto; contain-intrinsic-height: 64px; }
.frame { flex: none; width: 72px; height: 48px; }
.what { flex: 1; min-width: 0; font: var(--text-small); }
.what strong { display: block; font-weight: 550; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.what span { color: #cfc4bb; font-variant-numeric: tabular-nums; }
footer { display: flex; gap: 8px; padding: 10px 16px 14px; flex-wrap: wrap; border-top: 1px solid #3a322d; }
@media (max-width: 760px) { .tray { right: 12px; left: 12px; width: auto; max-height: 52dvh; } }
</style>
