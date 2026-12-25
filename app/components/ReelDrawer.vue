<script setup lang="ts">
import type { SheetDialog } from '#components'
import type { ReelInfo } from '#shared/types/api'

const props = defineProps<{ current: ReelInfo | null }>()
const emit = defineEmits<{ pick: [id: string], changed: [], forget: [id: string] }>()
const sheet = useTemplateRef<InstanceType<typeof SheetDialog>>('sheet')
const reels = ref<ReelInfo[] | null>(null), error = ref(''), name = ref(''), busy = ref(false)

async function load() {
  error.value = ''
  try { reels.value = await $fetch<ReelInfo[]>('/api/reels') }
  catch (e) { error.value = say(e) }
}
function open() { name.value = props.current?.title ?? ''; sheet.value?.open(); void load() }
async function change(body: { title?: string, pinned?: boolean }) {
  busy.value = true; error.value = ''
  try { await $fetch(`/api/reels/${props.current!.id}`, { method: 'PATCH', body }); emit('changed'); await load() }
  catch (e) { error.value = say(e) }
  finally { busy.value = false }
}
defineExpose({ open })
</script>

<template>
  <SheetDialog ref="sheet" title="Các cuộn phim" side>
    <form v-if="current && current.kind === 'auto'" class="now" @submit.prevent="change({ title: name })">
      <label for="reel-name">Tên cuộn đang bày</label>
      <div class="row">
        <input id="reel-name" v-model="name" class="field" maxlength="40" :placeholder="reelTitle({ ...current, title: null })" autocomplete="off">
        <button class="btn" :disabled="busy || name.trim() === (current.title ?? '')">Lưu tên</button>
      </div>
      <button type="button" class="btn pin" :aria-pressed="current.pinned" :disabled="busy" @click="change({ pinned: !current.pinned })">{{ current.pinned ? 'Đang ghim: mở web là thấy cuộn này' : 'Ghim: mở web là thấy cuộn này' }}</button>
      <button type="button" class="btn pin" @click="emit('forget', current.id)">Đừng gợi lại cả cuộn</button>
      <p class="why">Cả hai người sẽ không được gợi lại các tấm đang có trong cuộn. Ảnh thêm vào sau vẫn được gợi.</p>
      <p class="why"><NuxtLink to="/khong-goi-lai">Xem những tấm không gợi lại</NuxtLink></p>
    </form>
    <p v-if="error" class="error" role="alert">{{ error }} <button type="button" class="btn" @click="load">Tải lại</button></p>
    <ol v-if="reels">
      <li v-for="r in reels" :key="r.id">
        <button type="button" :aria-current="r.id === current?.id" @click="emit('pick', r.id); sheet?.close()">
          <img :src="r.cover" alt="" width="108" height="72" loading="lazy" crossorigin="anonymous">
          <span><strong>{{ reelTitle(r) }}</strong><span v-if="reelWhen(r)">{{ reelWhen(r) }}</span><span>{{ countOf(r) }}</span></span>
        </button>
      </li>
    </ol>
    <p v-else-if="!error" class="wait">Đang lấy các cuộn phim</p>
    <div class="set desk-only"><NuxtLink to="/thu" class="btn">Thư hẹn ngày</NuxtLink><NuxtLink to="/settings" class="btn">Cài đặt</NuxtLink></div>
  </SheetDialog>
</template>

<style scoped>
.now { padding-bottom: 20px; margin-bottom: 12px; border-bottom: 1px solid var(--rule); }
.row { display: flex; gap: 8px; } .row .field { flex: 1; min-width: 0; }
.pin { margin: 10px 8px 0 0; white-space: normal; text-align: left; }
li button { display: flex; gap: 16px; align-items: center; width: 100%; padding: 8px; border: 0; background: none; color: inherit; text-align: left; cursor: pointer; }
li button:hover { background: var(--glass-dim); }
li button[aria-current="true"] { box-shadow: inset 4px 0 0 var(--wax); }
li img { flex: none; width: 108px; height: 72px; object-fit: cover; border: 5px solid var(--film); border-left-width: 2px; border-right-width: 2px; background: var(--film); }
li span span, li strong { display: block; } li strong { font: var(--text-label); }
li span span { font: var(--text-small); color: var(--ink-soft); }
.why { margin-top: 8px; font: var(--text-small); color: var(--ink-soft); } .why a { display: inline-flex; align-items: center; min-height: 44px; color: var(--ink); text-decoration: underline; text-underline-offset: 4px; }
.wait { color: var(--ink-soft); } .set { margin-top: 20px; display: flex; gap: 8px; }
</style>
