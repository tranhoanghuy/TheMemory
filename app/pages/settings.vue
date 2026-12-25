<script setup lang="ts">
useHead({ title: 'Cài đặt' })
const { theme, toggle } = useLight()
const me = useMe(), up = useUploads()
const link = ref(''), error = ref(''), copied = ref(false), busy = ref(false)
const partner = computed(() => me.value?.people?.find(p => p.slot !== me.value?.slot))
async function invite() {
  busy.value = true; error.value = ''
  try { link.value = `${location.origin}/invite#${(await $fetch<{ token: string }>('/api/invite', { method: 'POST', body: {} })).token}` }
  catch (e) { error.value = say(e) }
  finally { busy.value = false }
}
async function copy() { try { await navigator.clipboard.writeText(link.value); copied.value = true } catch { error.value = 'Máy không cho chép tự động. Bôi đen đường dẫn rồi chép tay.' } }
async function out() {
  if (up.active.value && !confirm(`Còn ${up.active.value} tấm chưa gửi xong. Đăng xuất thì phải chọn lại các tấm này. Vẫn đăng xuất?`)) return
  await up.stopAll()
  await $fetch('/api/auth/logout', { method: 'POST', body: {} }).catch(() => {})
  location.assign('/login') // tải lại hẳn để không còn dữ liệu cũ trong bộ nhớ
}
</script>

<template>
  <main class="set">
    <NuxtLink to="/" class="btn">Về bàn sáng</NuxtLink>
    <h1>Cài đặt</h1>
    <section>
      <h2>Hai người</h2>
      <template v-if="partner"><p>{{ me?.people?.map(p => p.name).join(' và ') }} đang giữ chung kho này.</p></template>
      <template v-else>
        <p>Hiện chỉ có mình bạn. Mời người ấy vào để cùng thêm ảnh và viết ghi chú.</p>
        <button v-if="!link" type="button" class="btn main" :disabled="busy" @click="invite">Tạo lời mời</button>
        <div v-else>
          <label for="link">Gửi đường dẫn này cho người ấy. Dùng được một lần, trong 7 ngày.</label>
          <div class="row"><input id="link" class="field" readonly :value="link" @focus="($event.target as HTMLInputElement).select()"><button type="button" class="btn" @click="copy">{{ copied ? 'Đã chép' : 'Chép đường dẫn' }}</button></div>
        </div>
      </template>
      <p v-if="error" class="error" role="alert">{{ error }}</p>
    </section>
    <section>
      <h2>Ánh sáng</h2>
      <p>{{ theme === 'dark' ? 'Đang ở phòng tối, dịu mắt buổi đêm.' : 'Đèn bàn đang bật.' }}</p>
      <button type="button" class="btn" @click="toggle">{{ theme === 'dark' ? 'Bật đèn bàn' : 'Vào phòng tối' }}</button>
    </section>
    <section>
      <h2>Tài khoản</h2>
      <p>{{ me?.email }}</p>
      <button type="button" class="btn" @click="out">Đăng xuất</button>
    </section>
  </main>
</template>

<style scoped>
.set { min-height: 100dvh; background: var(--table-light), var(--glass); padding: calc(16px + env(safe-area-inset-top)) var(--gutter) 60px; }
h1 { margin: 32px 0 8px; } section { max-width: 640px; padding: 24px 0; border-top: 1px solid var(--rule); } h1 + section { border: 0; }
h2 { font: var(--text-heading); letter-spacing: 0; } section p { margin: 6px 0 16px; overflow-wrap: anywhere; }
.row { display: flex; gap: 8px; flex-wrap: wrap; } .row .field { flex: 1 1 240px; }
</style>
