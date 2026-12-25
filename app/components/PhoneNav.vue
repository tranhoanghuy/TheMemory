<script setup lang="ts">
// Thanh điều hướng trong tầm ngón cái, chỉ có trên điện thoại
defineEmits<{ add: [] }>()
const back = () => { if (document.visibilityState === 'visible') void refreshMe() } // để máy qua đêm, sáng ra có thể đã có thư tới ngày
onMounted(() => document.addEventListener('visibilitychange', back)); onBeforeUnmount(() => document.removeEventListener('visibilitychange', back))
</script>

<template>
  <nav class="phone-nav" aria-label="Điều hướng chính">
    <NuxtLink to="/">Bàn sáng</NuxtLink><NuxtLink to="/kho">Kho phim</NuxtLink>
    <button type="button" :class="{ red: ['/', '/kho'].includes($route.path) }" @click="$emit('add')">Thêm ảnh</button><NuxtLink to="/thu"><span>Thư<LetterDue short /></span></NuxtLink>
  </nav>
</template>

<style scoped>
.phone-nav { display: none; }
@media (max-width: 760px) {
  .phone-nav { position: fixed; left: 0; right: 0; bottom: 0; z-index: var(--z-nav); display: grid; grid-template-columns: repeat(4, 1fr); height: calc(56px + env(safe-area-inset-bottom)); padding-bottom: env(safe-area-inset-bottom); background: var(--film); }
  .phone-nav { border-top: 1px solid var(--film-rim); }
  .phone-nav > * { display: grid; place-items: center; margin: 5px 3px; border: 0; border-radius: 1px; background: none; color: #F4EDE6; font: var(--text-label); cursor: pointer; }
  .phone-nav > [aria-current="page"] { background: #F4EDE6; color: #15110F; } .phone-nav > .red { background: var(--wax); color: var(--on-wax); }
  .phone-nav > :focus-visible { box-shadow: inset 0 0 0 3px #fff; }
}
</style>
