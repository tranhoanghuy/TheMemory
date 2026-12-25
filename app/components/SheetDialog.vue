<script setup lang="ts">
defineProps<{ title: string, side?: boolean }>()
const emit = defineEmits<{ closed: [] }>()
const el = useTemplateRef<HTMLDialogElement>('el')
defineExpose({ open: () => el.value?.showModal(), close: () => el.value?.close(), shown: () => !!el.value?.open })
</script>

<template>
  <dialog ref="el" class="sheet" :class="{ side }" :aria-label="title" @close="emit('closed')" @click.self="el?.close()">
    <div class="in">
      <header><h2>{{ title }}</h2><button type="button" class="btn" @click="el?.close()">Đóng</button></header>
      <slot />
    </div>
  </dialog>
</template>

<style scoped>
.sheet { border: 0; padding: 0; margin: auto; width: min(520px, calc(100vw - 24px)); max-height: calc(100dvh - 24px); background: var(--glass); color: var(--ink); box-shadow: var(--lift-2); overflow-y: auto; overscroll-behavior: contain; }
.sheet::backdrop { background: rgb(12 14 14 / .55); }
.side { margin: 0 auto 0 0; height: 100dvh; max-height: none; width: min(460px, 100vw); }
/* Ngăn tủ: vật nặng, trượt từ mép trái. Trình duyệt cũ thì hiện ngay. */
@media (prefers-reduced-motion: no-preference) {
  .side { transform: translateX(-100%); transition: transform 180ms ease-in, overlay 180ms allow-discrete, display 180ms allow-discrete; }
  .side[open] { transform: none; transition: transform 520ms var(--ease-drawer), overlay 520ms allow-discrete, display 520ms allow-discrete; }
  @starting-style { .side[open] { transform: translateX(-100%); } }
}
.in { padding: 16px 20px calc(24px + env(safe-area-inset-bottom)); }
header { display: flex; justify-content: space-between; align-items: center; gap: 12px; margin-bottom: 16px; }
h2 { font: var(--text-heading); letter-spacing: 0; }
@media (max-width: 760px) { .sheet:not(.side) { margin: auto auto 0; width: 100vw; max-width: 100vw; } }
</style>
