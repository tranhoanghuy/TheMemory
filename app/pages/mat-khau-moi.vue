<script setup lang="ts">
useHead({ title: 'Chọn mật khẩu mới' })
/* Mã nằm sau dấu # nên không gửi lên máy chủ khi mở trang. Mở bao nhiêu lần cũng chưa mất, bấm đặt mới dùng tới. */
const token = ref<string | null>(null), password = ref(''), busy = ref(false), error = ref(''), over = ref(false), done = ref(false), up = useUploads()
function read() {
  token.value = /^#ma=([\w-]{20,128})$/.exec(location.hash)?.[1] ?? ''
  error.value = ''; over.value = false
  history.replaceState(history.state, '', '/mat-khau-moi') // không để mã nằm lại trên thanh địa chỉ và lịch sử
}
onMounted(() => { read(); addEventListener('hashchange', read) })
onBeforeUnmount(() => removeEventListener('hashchange', read))
async function go() {
  busy.value = true; error.value = ''
  try {
    await $fetch('/api/auth/reset', { method: 'POST', body: { token: token.value, password: password.value } })
    await up.stopAll().catch(() => {}) // máy này đăng nhập lại từ đầu nên cũng dọn ảnh cất trên máy
    location.replace('/login#mat-khau-moi')
  }
  catch (e) {
    const next = (e as { data?: { data?: { token?: string } } }).data?.data?.token
    if (next) token.value = next
    if (codeOf(e) === 'half_done') { done.value = true; await up.stopAll().catch(() => {}) } // mật khẩu đã đổi, mã đã dùng xong
    error.value = say(e); over.value = codeOf(e) === 'bad_link'; busy.value = false
  }
}
</script>

<template>
  <main class="door">
    <div class="paper">
      <h1>Chọn mật khẩu mới</h1>
      <p v-if="token === ''" class="say" role="alert">Trang này cần mở từ link trong email. Nếu bạn vừa tải lại trang, hãy quay lại email và bấm link lần nữa, link chưa mất đâu.</p>
      <p v-else-if="done" class="error" role="alert">{{ error }}</p>
      <form v-else @submit.prevent="go">
        <p class="say">Đặt xong, mọi thiết bị đang đăng nhập bằng tài khoản này phải đăng nhập lại.</p>
        <PassField id="password" v-model="password" label="Mật khẩu mới" fresh />
        <p v-if="error" class="error" role="alert">{{ error }}</p>
        <button v-if="!over" class="btn main go" :disabled="busy || !token">{{ busy ? 'Đợi một chút' : 'Đặt mật khẩu mới' }}</button>
      </form>
      <p class="other"><NuxtLink v-if="token === '' || over" to="/quen-mat-khau">Xin link mới</NuxtLink><NuxtLink to="/login">Về trang đăng nhập</NuxtLink></p>
    </div>
    <DoorDeco />
  </main>
</template>

<style scoped src="~/assets/css/door.css" />
