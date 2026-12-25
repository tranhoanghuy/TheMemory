<script setup lang="ts">
// Hoàn tác trong 10 giây. Đang trỏ vào hoặc đang focus thì đồng hồ dừng.
const now = ref<{ text: string, undo?: () => void } | null>(null), left = ref(0)
let held = false, timer = 0
/** Hộp thoại đang mở che và khóa mọi thứ ngoài nó, nên lời báo phải vào hẳn bên trong */
const host = shallowRef<HTMLElement | null>(null)
function show(text: string, undo?: () => void) {
  const top = [...document.querySelectorAll<HTMLElement>('dialog[open]')].at(-1) ?? null
  host.value = top
  top?.addEventListener('close', () => { if (host.value === top) host.value = null }, { once: true })
  clearInterval(timer)
  now.value = { text, undo }; left.value = undo ? 10 : 5; held = false
  timer = window.setInterval(() => { if (!held && --left.value <= 0) hide() }, 1000)
}
function hide() { clearInterval(timer); now.value = null }
onBeforeUnmount(() => clearInterval(timer))
defineExpose({ show })
</script>

<template>
  <Teleport :to="host ?? 'body'" :disabled="!host">
  <div class="spot" role="status">
    <div v-if="now" class="notice" @pointerenter="held = true" @pointerleave="held = false" @focusin="held = true" @focusout="held = false">
      <span>{{ now.text }}</span>
      <button v-if="now.undo" type="button" @click="now.undo(); hide()">Hoàn tác <span aria-hidden="true">({{ left }})</span></button>
    </div>
  </div>
  </Teleport>
</template>

<style scoped>
.spot { position: fixed; left: 0; right: 0; bottom: calc(84px + var(--nav) + env(safe-area-inset-bottom)); display: flex; justify-content: center; pointer-events: none; z-index: var(--z-notice); padding: 0 12px; }
.notice { pointer-events: auto; display: flex; align-items: center; gap: 8px; background: var(--ink); color: var(--glass); padding: 4px 4px 4px 18px; min-height: 52px; font: var(--text-label); border-radius: var(--radius-control); }
.notice > span { padding-right: 14px; }
button { flex: none; white-space: nowrap; min-height: 44px; padding: 0 14px; border: 0; background: none; color: inherit; font: inherit; text-decoration: underline; text-underline-offset: 4px; cursor: pointer; font-variant-numeric: tabular-nums; }
button:focus-visible { box-shadow: inset 0 0 0 2px var(--glass); }
</style>
