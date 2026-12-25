<script setup lang="ts">
// Thanh điều hướng trong tầm ngón cái, chỉ có trên điện thoại
defineEmits<{ add: [] }>()
</script>

<template>
  <nav class="phone-nav" aria-label="Điều hướng chính">
    <NuxtLink to="/">Bàn sáng</NuxtLink><NuxtLink to="/kho">Kho phim</NuxtLink>
    <button type="button" @click="$emit('add')">Thêm ảnh</button><NuxtLink to="/thu">Thư</NuxtLink>
  </nav>
</template>

<style scoped>
.phone-nav { display: none; }
@media (max-width: 760px) {
  .phone-nav { position: fixed; left: 0; right: 0; bottom: 0; z-index: var(--z-nav); display: grid; grid-template-columns: repeat(4, 1fr); height: calc(56px + env(safe-area-inset-bottom)); padding-bottom: env(safe-area-inset-bottom); background: var(--film); }
  .phone-nav > * { display: grid; place-items: center; border: 0; border-top: 3px solid transparent; background: none; color: #F4EDE6; font: var(--text-label); cursor: pointer; }
  .phone-nav > [aria-current="page"] { border-top-color: var(--wax); } .phone-nav > button { background: var(--wax); color: var(--on-wax); }
  .phone-nav > :focus-visible { box-shadow: inset 0 0 0 3px #fff; }
}
</style>
