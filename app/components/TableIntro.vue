<script setup lang="ts">
// Phần chớp đèn chạy bằng CSS nên bắt đầu ngay khi có HTML, không đợi JavaScript.
const emit = defineEmits<{ done: [] }>()
const on = ref(true)
function finish() {
  if (!on.value) return
  on.value = false
  try { localStorage.setItem('intro', '1') } catch { /* chế độ riêng tư */ }
  emit('done')
}
onMounted(() => {
  const el = document.querySelector('.intro')
  const running = el?.getAnimations().some(a => a.playState !== 'finished')
  if (!running) return finish()
  addEventListener('keydown', finish, { once: true })
})
onBeforeUnmount(() => removeEventListener('keydown', finish))
</script>

<template>
  <div v-if="on" class="intro" @animationend.self="finish" @pointerdown="finish">
    <button type="button" class="btn skip" @click="finish">Bỏ qua</button>
  </div>
</template>

<style scoped>
.intro { position: fixed; inset: 0; z-index: var(--z-notice); background: radial-gradient(circle at 32% 30%, #1b2120, #070808 70%); animation: lamp 1.9s linear forwards; }
/* Hai lần chớp rồi sáng hẳn. Dưới ngưỡng 3 lần mỗi giây của WCAG. */
@keyframes lamp {
  0%, 24% { opacity: 1; }
  27% { opacity: .5; } 31% { opacity: .97; }
  48% { opacity: .96; } 51% { opacity: .35; } 56% { opacity: .82; }
  66% { opacity: .8; }
  100% { opacity: 0; }
}
@keyframes lamp-short { from { opacity: .85; } to { opacity: 0; } }
:global([data-intro="short"] .intro) { animation: lamp-short .45s ease-out forwards; }
:global([data-intro="short"] .intro .skip) { display: none; }
.skip { position: absolute; right: max(var(--gutter), env(safe-area-inset-right)); bottom: calc(24px + env(safe-area-inset-bottom)); }
@media (prefers-reduced-motion: reduce) { .intro { animation: lamp-short var(--fade) linear forwards !important; } }
</style>
