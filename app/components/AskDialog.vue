<script setup lang="ts">
import type { SheetDialog } from '#components'

interface Question { title: string, text: string, yes: string, no: string, risk?: boolean }
const sheet = useTemplateRef<InstanceType<typeof SheetDialog>>('sheet'), q = ref<Question | null>(null)
let done: ((yes: boolean) => void) | undefined
function answer(yes: boolean) { done?.(yes); done = undefined; sheet.value?.close() }
/** Hỏi trước khi bỏ thứ không lấy lại được. Đóng hộp thoại tính là không. */
defineExpose({ ask: (v: Question) => { answer(false); q.value = v; sheet.value?.open(); return new Promise<boolean>((r) => { done = r }) } })
</script>

<template>
  <SheetDialog ref="sheet" :title="q?.title ?? ''" @closed="answer(false)">
    <p>{{ q?.text }}</p>
    <div class="acts"><button type="button" class="btn" @click="answer(false)">{{ q?.no }}</button><button type="button" class="btn" :class="q?.risk ? 'risk' : 'main'" @click="answer(true)">{{ q?.yes }}</button></div>
  </SheetDialog>
</template>

<style scoped>
.acts { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 20px; }
</style>
