<script setup lang="ts">
import type { SheetDialog } from '#components'
import type { Memory } from '#shared/types/api'

const emit = defineEmits<{ saved: [m: Memory], remove: [m: Slide] }>()
const sheet = useTemplateRef<InstanceType<typeof SheetDialog>>('sheet')
const item = ref<Slide | null>(null), mode = ref<'note' | 'info'>('note')
const text = ref(''), date = ref(''), time = ref(''), place = ref(''), alt = ref('')
const busy = ref(false), error = ref('')
const me = useMe()

async function open(m: Slide, what: 'note' | 'info') {
  item.value = m; mode.value = what; error.value = ''
  text.value = m.notes.find(n => n.by === me.value?.slot)?.text ?? ''
  date.value = m.date?.slice(0, 10) ?? ''; time.value = m.date?.slice(11, 16) ?? ''
  place.value = m.place ?? ''; alt.value = m.alt ?? ''
  await nextTick(); sheet.value?.open()
}
async function save() {
  const m = item.value!
  busy.value = true; error.value = ''
  try {
    const r = mode.value === 'note'
      ? await $fetch<Memory>(`/api/memories/${m.id}/note`, { method: 'PUT', body: { text: text.value } })
      : await $fetch<Memory>(`/api/memories/${m.id}`, { method: 'PATCH', body: { place: place.value, alt: alt.value, ...stamp(m) } })
    emit('saved', r)
    sheet.value?.close()
  }
  catch (e) { error.value = say(e) }
  finally { busy.value = false }
}
/** Chỉ gửi ngày khi thật sự đổi, để không mất phần giây máy ảnh đã ghi */
function stamp(m: Slide) {
  const now = date.value ? `${date.value}T${time.value || '12:00'}` : null
  return now === (m.date?.slice(0, 16) ?? null) ? {} : { date: now }
}
defineExpose({ open })
</script>

<template>
  <SheetDialog ref="sheet" :title="mode === 'note' ? 'Ghi chú của bạn' : 'Ngày và nơi chụp'">
    <form v-if="item" @submit.prevent="save">
      <template v-if="mode === 'note'">
        <label for="note">Viết gì đó cho tấm này</label>
        <textarea id="note" v-model="text" class="field pen" rows="5" maxlength="4000" />
      </template>
      <template v-else>
        <div class="two">
          <div><label for="date">Ngày chụp</label><input id="date" v-model="date" class="field" type="date" min="1900-01-01"></div>
          <div><label for="time">Giờ</label><input id="time" v-model="time" class="field" type="time" :disabled="!date"></div>
        </div>
        <label for="place">Nơi chụp</label>
        <input id="place" v-model="place" class="field" maxlength="120" autocomplete="off">
        <label for="alt">Trong ảnh có gì</label>
        <input id="alt" v-model="alt" class="field" maxlength="300" autocomplete="off" aria-describedby="alt-tip">
        <p id="alt-tip" class="tip">Dành cho người nghe trình đọc màn hình, và để tìm lại ảnh sau này.</p>
      </template>
      <p v-if="error" class="error" role="alert">{{ error }}</p>
      <div class="acts">
        <button class="btn main" :disabled="busy">{{ busy ? 'Đang lưu' : mode === 'note' ? 'Lưu ghi chú' : 'Lưu ngày, nơi chụp' }}</button>
        <button v-if="mode === 'info'" type="button" class="btn" @click="sheet?.close(); emit('remove', item)">Xóa tấm này</button>
      </div>
    </form>
  </SheetDialog>
</template>

<style scoped>
.pen { font: var(--text-note); resize: vertical; }
.two { display: grid; grid-template-columns: 1.5fr 1fr; gap: 12px; }
.tip { font: var(--text-small); color: var(--ink-soft); margin-top: 6px; }
.acts { display: flex; justify-content: space-between; gap: 8px; margin-top: 20px; flex-wrap: wrap; }
</style>
