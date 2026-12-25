<script setup lang="ts">
// Ghi âm hoặc quay ngay trong trình duyệt. Bản ghi nằm trên máy cho tới khi niêm phong.
const props = defineProps<{ kind: 'audio' | 'video', locked?: boolean }>() // locked: đang gửi, không cho ghi đè
const tape = defineModel<Blob | null>({ required: true })
const LIMIT = 300
const state = ref<'idle' | 'asking' | 'on'>('idle'), secs = ref(0), error = ref(''), url = ref('')
const live = useTemplateRef<HTMLVideoElement>('live')
let stream: MediaStream | undefined, rec: MediaRecorder | undefined, timer = 0, gone = false

watch(tape, (b) => { URL.revokeObjectURL(url.value); url.value = b ? URL.createObjectURL(b) : '' })
onBeforeUnmount(() => { gone = true; rec?.state === 'recording' && rec.stop(); off(); URL.revokeObjectURL(url.value) })
function off() { clearInterval(timer); stream?.getTracks().forEach(t => t.stop()); stream = undefined }

async function start() {
  error.value = ''
  if (!navigator.mediaDevices || typeof MediaRecorder === 'undefined') { error.value = 'Trình duyệt này không ghi được. Thử Chrome hoặc Safari bản mới.'; return }
  state.value = 'asking'
  try {
    const got = await navigator.mediaDevices.getUserMedia({ audio: true, video: props.kind === 'video' && { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } } })
    if (gone) { got.getTracks().forEach(t => t.stop()); return }
    stream = got
    // Ưu tiên MP4 vì máy nào cũng phát được, kể cả nhiều năm sau
    const types = props.kind === 'video' ? ['video/mp4;codecs=avc1.42001f,mp4a.40.2', 'video/mp4', 'video/webm'] : ['audio/mp4;codecs=mp4a.40.2', 'audio/mp4', 'audio/webm']
    rec = new MediaRecorder(stream, { mimeType: types.find(t => MediaRecorder.isTypeSupported(t)), videoBitsPerSecond: 2_500_000, audioBitsPerSecond: 128_000 })
    const parts: Blob[] = []
    rec.ondataavailable = e => parts.push(e.data)
    rec.onstop = () => { off(); state.value = 'idle'; if (!gone) tape.value = new Blob(parts, { type: rec!.mimeType.split(';')[0] }) }
    rec.start(1000)
    secs.value = 0; state.value = 'on'
    timer = window.setInterval(() => { if (++secs.value >= LIMIT) stop() }, 1000)
    await nextTick(); if (live.value) live.value.srcObject = stream
  }
  catch (e) {
    off(); state.value = 'idle'
    const what = props.kind === 'video' ? 'camera và micro' : 'micro'
    error.value = (e as Error).name === 'NotAllowedError' ? `Trình duyệt đang chặn ${what}. Mở quyền cho trang này rồi thử lại.` : `Không tìm thấy ${what} trên máy này.`
  }
}
function stop() { if (rec?.state === 'recording') rec.stop() }
watch(state, s => hush(s !== 'idle'), { flush: 'sync' })
onBeforeUnmount(() => hush(false))
defineExpose({ busy: computed(() => state.value !== 'idle') })
const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
</script>

<template>
  <div class="rec">
    <div v-if="state === 'on'" class="now">
      <p class="time"><span aria-hidden="true" class="dot" />{{ kind === 'video' ? 'Đang quay' : 'Đang ghi' }} <output>{{ clock(secs) }}</output> / {{ clock(LIMIT) }}</p>
      <button type="button" class="btn" @click="stop">{{ kind === 'video' ? 'Dừng quay' : 'Dừng ghi' }}</button>
    </div>
    <video v-if="state === 'on' && kind === 'video'" ref="live" class="view mirror" autoplay muted playsinline aria-label="Hình đang quay" />
    <video v-else-if="tape && kind === 'video'" class="view" :src="url" controls playsinline aria-label="Video vừa quay" />
    <audio v-else-if="tape && state === 'idle'" :src="url" controls aria-label="Đoạn vừa ghi" />
    <button v-if="state !== 'on'" type="button" class="btn" :disabled="locked || state === 'asking'" @click="start">{{ tape ? (kind === 'video' ? 'Quay lại từ đầu' : 'Ghi lại từ đầu') : kind === 'video' ? 'Bắt đầu quay' : 'Bắt đầu ghi' }}</button>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
  </div>
</template>

<style scoped>
.rec { min-height: 168px; display: flex; flex-direction: column; justify-content: center; align-items: flex-start; gap: 14px; padding: 16px; background: var(--glass-dim); }
.view { width: 100%; max-height: 52dvh; background: #15110F; } .mirror { transform: scaleX(-1); } audio { width: 100%; }
/* Nút dừng nằm trên hình, hình cao mấy cũng không đẩy nó xuống dưới thanh điều hướng */
.now { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px 16px; width: 100%; }
.time { font: var(--text-label); font-variant-numeric: tabular-nums; } .dot { display: inline-block; width: 10px; height: 10px; border-radius: 50%; background: var(--wax); margin-right: 8px; }
.error { margin: 0; }
</style>
