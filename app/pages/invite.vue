<script setup lang="ts">
// Mã mời nằm sau dấu # nên không lọt vào log máy chủ hay lịch sử giới thiệu trang
useHead({ title: 'Lời mời' })
const me = useMe(), stuck = ref(false)
onMounted(async () => {
  if (me.value?.slot !== undefined) { stuck.value = true; return }
  try { sessionStorage.setItem('invite', location.hash.slice(1)) } catch { /* chế độ riêng tư */ }
  await navigateTo('/login', { replace: true })
})
</script>

<template>
  <main class="note"><template v-if="stuck"><h1>Bạn đã có kho rồi</h1><p>Lời mời này dành cho người ấy. Nếu bạn đang thử, hãy mở nó bằng tài khoản khác.</p><NuxtLink to="/" class="btn">Về bàn sáng</NuxtLink></template><p v-else>Đang mở lời mời</p></main>
</template>

<style scoped>
.note { min-height: 100dvh; display: flex; flex-direction: column; justify-content: center; align-items: flex-start; gap: 14px; padding: var(--gutter); background: var(--table-light), var(--glass); }
</style>
