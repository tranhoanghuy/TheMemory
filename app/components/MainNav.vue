<script setup lang="ts">
// Một thanh cho mọi trang: dải phim đen ở mép trên máy tính, trong tầm ngón cái trên điện thoại
defineEmits<{ add: [] }>()
const props = defineProps<{ calm?: boolean }>() // trang đang có nút chính khác
const route = useRoute(), parent: Record<string, string> = { '/thung-rac': '/kho', '/khong-goi-lai': '/settings' }
/** Trang con sáng đèn ở trang cha, nhưng chỉ đúng trang mới có aria-current */
const on = (path: string) => route.path === path || parent[route.path] === path
const red = computed(() => !props.calm && ['/', '/kho'].includes(route.path)) // trang khác có việc chính riêng
const back = () => { if (document.visibilityState === 'visible') void refreshMe() } // để máy qua đêm, sáng ra có thể đã có thư tới ngày
onMounted(() => document.addEventListener('visibilitychange', back)); onBeforeUnmount(() => document.removeEventListener('visibilitychange', back))
</script>

<template>
  <nav class="main-nav" aria-label="Điều hướng chính">
    <NuxtLink to="/" :class="{ on: on('/') }">Bàn sáng</NuxtLink><NuxtLink to="/chuyen-di" :class="{ on: route.path.startsWith('/chuyen-di') }">Chuyến đi</NuxtLink><NuxtLink to="/kho" :class="{ on: on('/kho') }">Kho phim</NuxtLink>
    <button type="button" class="thumb" :class="{ red }" @click="$emit('add')">Thêm ảnh</button><NuxtLink to="/thu" :class="{ on: on('/thu') }"><span>Thư<LetterDue short /></span></NuxtLink>
    <NuxtLink to="/settings" :class="{ on: on('/settings') }">Cài đặt</NuxtLink><button type="button" class="wide end" :class="{ red }" @click="$emit('add')">Thêm ảnh</button>
  </nav>
</template>

<style scoped>
.main-nav { position: fixed; left: 0; right: 0; z-index: var(--z-nav); background: var(--film); }
.main-nav > * { display: grid; place-items: center; border: 0; border-radius: 1px; background: none; color: #F4EDE6; font: var(--text-label); white-space: nowrap; cursor: pointer; }
.main-nav > .on { background: #F4EDE6; color: #15110F; } .main-nav > .red { background: var(--wax); color: var(--on-wax); }
.main-nav > :focus-visible { box-shadow: inset 0 0 0 3px #fff; } .main-nav > :is(.on, .red):focus-visible { box-shadow: inset 0 0 0 2px var(--film), 0 0 0 2px #fff; }
@media (min-width: 761px) {
  .main-nav { top: 0; display: flex; align-items: center; gap: 4px; height: var(--bar); padding: env(safe-area-inset-top) var(--gutter) 0; border-bottom: 1px solid var(--film-rim); }
  .main-nav > * { height: 44px; padding: 0 16px; } .main-nav > .thumb { display: none; } .end { margin-left: auto; }
  .main-nav > a:first-child { margin-left: -16px; } /* chữ thẳng lề trang, trang nào cũng đứng đúng một chỗ */
  @media (hover: hover) { .main-nav > :not(.on, .red):hover { text-decoration: underline; text-underline-offset: 5px; } }
}
@media (max-width: 760px) {
  .main-nav { bottom: 0; display: flex; padding-inline: 2px; height: calc(56px + env(safe-area-inset-bottom)); padding-bottom: env(safe-area-inset-bottom); border-top: 1px solid var(--film-rim); }
  .main-nav > * { flex: 1 1 auto; margin: 5px 0; min-width: 44px; font-size: .8125rem; } .main-nav > .wide { display: none; }
}
</style>
