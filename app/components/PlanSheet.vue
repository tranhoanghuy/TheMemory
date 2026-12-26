<script setup lang="ts">
import type { SheetDialog } from '#components'
import type { Plan } from '#shared/types/api'

/** Lên lịch hoặc sửa một chuyến sắp tới. begun: chuyến đã có ảnh, nên chỉ sửa ngày; tên thì đổi ở trang chuyến. */
const props = defineProps<{ begun?: boolean }>()
const emit = defineEmits<{ saved: [text: string, undo?: () => void] }>()
const sheet = useTemplateRef<InstanceType<typeof SheetDialog>>('sheet')
const old = ref<Plan | null>(null), title = ref(''), starts = ref(''), ends = ref(''), busy = ref(false), oops = ref('')
const today = ref('')
function open(p?: Plan) {
  today.value = new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10)
  old.value = p ?? null; title.value = p?.title ?? ''; starts.value = p?.starts ?? ''; ends.value = p?.ends ?? ''; oops.value = ''
  sheet.value?.open()
}
watch(starts, (v) => { if (v && (!ends.value || ends.value < v)) ends.value = v })
async function run(work: () => Promise<unknown>, text: string, undo?: () => void) {
  if (busy.value) return
  busy.value = true; oops.value = ''
  try { await work(); sheet.value?.close(); emit('saved', text, undo) }
  catch (e) { oops.value = say(e) }
  finally { busy.value = false }
}
const body = () => ({ title: title.value, starts: starts.value, ends: ends.value })
const save = () => run(() => old.value ? $fetch(`/api/plans/${old.value.id}`, { method: 'PUT', body: body() }) : $fetch('/api/plans', { method: 'POST', body: body() }), old.value ? 'Đã sửa lịch' : 'Đã lên lịch')
function drop() {
  const p = old.value!, was = { title: p.title, starts: p.starts, ends: p.ends }
  void run(() => $fetch(`/api/plans/${p.id}`, { method: 'DELETE' }), props.begun ? 'Đã bỏ lịch, ảnh vẫn ở đây' : 'Đã bỏ chuyến này', props.begun || p.wait < 0 ? undefined : () => void $fetch('/api/plans', { method: 'POST', body: was }).then(() => emit('saved', 'Đã trả lại lịch'), e => emit('saved', say(e))))
}
defineExpose({ open })
</script>

<template>
  <SheetDialog ref="sheet" :title="begun ? 'Ngày đi' : old ? 'Sửa chuyến sắp tới' : 'Lên chuyến mới'">
    <form @submit.prevent="save">
      <template v-if="!begun"><label for="plan-name">Tên</label><input id="plan-name" v-model="title" class="field" maxlength="40" required placeholder="Đi Huế" autocomplete="off"></template>
      <div class="days">
        <div><label for="plan-from">Ngày đi</label><input id="plan-from" v-model="starts" class="field" type="date" required></div>
        <div><label for="plan-to">Ngày về</label><input id="plan-to" v-model="ends" class="field" type="date" :min="old || starts > today ? starts : today" required></div>
      </div>
      <p v-if="starts && ends >= starts" class="read">{{ dateRange(starts, ends) }}</p>
      <p class="soft">Ảnh chụp trong những ngày này, thêm vào từ giờ trở đi, sẽ tự vào chuyến. Ảnh đã có trong kho thì giữ nguyên chỗ.<template v-if="begun"> Bỏ lịch thì ảnh vẫn ở lại chuyến. Ảnh thêm sau được xếp theo giờ và nơi chụp như bình thường.</template></p>
      <p v-if="oops" class="error" role="alert">{{ oops }}</p>
      <div class="end"><button class="btn main" :disabled="busy">{{ old ? 'Lưu lịch' : 'Lên lịch' }}</button><button v-if="old" type="button" class="link" :disabled="busy" @click="drop">{{ begun ? 'Bỏ lịch' : 'Bỏ chuyến này' }}</button></div>
    </form>
  </SheetDialog>
</template>

<style scoped>
.days { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; margin: 14px 0; } .soft { color: var(--ink-soft); font: var(--text-small); }
.read { font: var(--text-label); margin-bottom: 8px; }
.end { display: flex; flex-wrap: wrap; align-items: center; gap: 16px; margin-top: 16px; }
</style>
