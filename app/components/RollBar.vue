<script setup lang="ts">
import type { AskDialog, FilmTin, SheetDialog } from '#components'
import type { RollInfo } from '#shared/types/api'

/** Cuộn phim chờ tráng: một dải hẹp trên bàn, bấm thì diễn cảnh mở hộp rồi bày cuộn đó */
const props = defineProps<{ rolls: RollInfo[], names: string[], me?: 0 | 1, today: string }>()
const emit = defineEmits<{ see: [reelId: string] }>()
const asker = useTemplateRef<InstanceType<typeof AskDialog>>('asker'), sheet = useTemplateRef<InstanceType<typeof SheetDialog>>('sheet')
const roll = computed(() => props.rolls[0]), opening = ref<RollInfo | null>(null), shut = ref(true), busy = ref(false), error = ref('')
let reel = ''
const early = computed(() => !!roll.value && roll.value.openedBy === null && !roll.value.ready)
const text = computed(() => {
  const r = roll.value
  if (!r) return ''
  if (r.openedBy !== null) return `${props.names[r.openedBy]} đã mở ${r.early ? 'sớm ' : ''}cuộn ${r.total} tấm`
  return r.ready ? `Cuộn ${r.total} tấm đã tráng xong` : `${r.total} tấm đang chờ, mở lúc 8:00 ${r.day === props.today ? 'sáng nay' : 'sáng mai'}`
})
async function open() {
  const r = roll.value!, other = props.names[props.me === 0 ? 1 : 0]
  if (early.value && !await asker.value?.ask({ title: 'Mở sớm cuộn này?', text: `Mở bây giờ thì cả hai xem được ngay. ${other} sẽ thấy là bạn đã mở sớm.`, yes: 'Mở sớm', no: 'Để tới sáng' })) return
  busy.value = true; error.value = ''
  try {
    reel = (await $fetch<{ reelId: string }>(`/api/rolls/${r.id}/open`, { method: 'POST' })).reelId
    shut.value = true; opening.value = r
    await nextTick(); sheet.value?.open()
    requestAnimationFrame(() => { shut.value = false })
  }
  catch (e) { error.value = say(e) }
  finally { busy.value = false }
}
/** Diễn xong, bỏ qua hay đóng hộp thoại đều tới cùng một chỗ */
function done() { if (!opening.value) return; opening.value = null; sheet.value?.close(); emit('see', reel) }
const tin = useTemplateRef<InstanceType<typeof FilmTin>>('tin')
</script>

<template>
  <div v-if="roll" class="roll" role="group" aria-label="Cuộn phim chờ tráng">
    <p>{{ error || text }}<small v-if="rolls.length > 1">, còn {{ rolls.length - 1 }} cuộn nữa</small></p>
    <button type="button" :disabled="busy" @click="open">{{ early ? 'Mở sớm' : 'Mở cuộn phim' }}</button>
    <AskDialog ref="asker" />
    <SheetDialog ref="sheet" title="Mở cuộn phim" @closed="done"><div v-if="opening" class="scene" @click="tin?.skip()"><FilmTin ref="tin" stage :opens-on="opening.day" :shut="shut" @settled="done" /></div></SheetDialog>
  </div>
</template>

<style scoped>
.roll { display: flex; align-items: center; gap: 6px; width: max-content; max-width: 100%; min-height: 48px; padding: 2px 2px 2px 14px; background: var(--film); color: #F4EDE6; box-shadow: inset 0 0 0 1px var(--film-rim); border-radius: 1px; }
.roll > p { font: var(--text-label); font-variant-numeric: tabular-nums; min-width: 0; } small { font: var(--text-small); }
.roll > button { flex: none; min-height: 44px; padding: 0 12px; border: 0; background: none; color: inherit; font: var(--text-label); text-decoration: underline; text-underline-offset: 4px; cursor: pointer; }
.roll > button:focus-visible { box-shadow: inset 0 0 0 3px #fff; }
.scene { overflow: hidden; }
</style>
