<script setup lang="ts">
import type { SheetDialog } from '#components'
import type { Recall } from '#shared/types/api'

/** Ngày này năm xưa. Mỗi ngày hiện một lần, xem hoặc đóng rồi thì thôi. */
const props = defineProps<{ names: string[], today: string }>()
const emit = defineEmits<{ hidden: [id: string], hiddenReel: [reelId: string], see: [reelId: string] }>()
const it = ref<Recall | null>(null), shown = ref(false), asking = ref(false), sheet = useTemplateRef<InstanceType<typeof SheetDialog>>('sheet')
const when = computed(() => it.value ? `Ngày này ${it.value.years} năm trước` : '')
onMounted(async () => {
  try { if (localStorage.getItem('recall') === props.today) return } catch { /* chế độ riêng tư */ }
  it.value = await $fetch<Recall | null>('/api/recall', { query: { today: props.today } }).catch(() => null) // lời gợi thêm, hỏng thì thôi
  shown.value = !!it.value
})
function done() { shown.value = false; try { localStorage.setItem('recall', props.today) } catch { /* chế độ riêng tư */ } }
function look() { done(); asking.value = false; sheet.value?.open() }
function hide() { done(); sheet.value?.close(); emit('hidden', it.value!.memory.id) }
function hideReel() { done(); sheet.value?.close(); emit('hiddenReel', it.value!.reelId) }
</script>

<template>
  <aside v-if="shown && it" class="recall" aria-label="Ngày này năm xưa">
    <img :src="it.memory.sm" alt="" crossorigin="anonymous">
    <div><strong>{{ when }}</strong><div class="acts"><button type="button" class="btn lit" @click="look">Xem lại tấm này</button><button type="button" class="btn" @click="done">Để sau</button></div></div>
  </aside>
  <SheetDialog ref="sheet" :title="when">
    <template v-if="it">
      <img class="big" :src="it.memory.hi" :alt="altOf(it.memory)" :width="it.memory.w" :height="it.memory.h" crossorigin="anonymous">
      <p>{{ caption(it.memory) }}</p>
      <p v-for="n in it.memory.notes" :key="n.by" class="note"><small>{{ names[n.by] }}</small>{{ n.text }}</p>
      <div class="acts"><button type="button" class="btn main" @click="sheet?.close(); emit('see', it.reelId)">Bày cả cuộn lên bàn</button></div>
      <button type="button" class="link hush" :aria-expanded="asking" @click="asking = !asking">Không muốn được gợi lại</button>
      <div v-if="asking">
        <div class="acts"><button type="button" class="btn" @click="hide">Đừng gợi lại tấm này</button><button type="button" class="btn" @click="hideReel">Đừng gợi lại cả cuộn</button></div>
        <p class="why">Thôi gợi lại thì áp dụng cho cả hai người. Ảnh vẫn ở trong kho, và bật lại được trong Cài đặt.</p>
      </div>
    </template>
  </SheetDialog>
</template>

<style scoped>
.recall { position: fixed; right: max(var(--gutter), env(safe-area-inset-right)); bottom: calc(84px + var(--nav) + env(safe-area-inset-bottom)); z-index: var(--z-nav); display: flex; gap: 14px; align-items: center; max-width: calc(100vw - 24px); padding: 12px; background: var(--film); color: #F4EDE6; box-shadow: var(--lift-2); }
.recall img { width: 84px; height: 84px; object-fit: cover; } strong { font: var(--text-label); }
.acts { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 10px; } .recall .btn.lit { background: #F4EDE6; color: #15110F; border-color: #F4EDE6; } .recall .btn:not(.lit) { background: none; color: inherit; border-color: #8d8078; }
.hush { margin-top: 8px; } .hush + div .acts { margin-top: 4px; }
.big { width: 100%; height: auto; max-height: 58dvh; object-fit: contain; background: var(--glass-dim); margin-bottom: 10px; } .why { margin-top: 12px; font: var(--text-small); color: var(--ink-soft); } .note { font: var(--text-note); margin-top: 10px; } .note small { display: block; font: var(--text-small); color: var(--ink-soft); }
@media (max-width: 760px) { .recall { right: 12px; left: 12px; } .recall .btn { padding: 0 10px; } }
</style>
