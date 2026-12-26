<script setup lang="ts">
useHead({ title: 'Quên mật khẩu' })
const email = useState('login-email', () => ''), busy = ref(false), error = ref(''), sent = ref('')
async function go() {
  busy.value = true; error.value = ''
  try { await $fetch('/api/auth/forgot', { method: 'POST', body: { email: email.value } }); sent.value = email.value }
  catch (e) { error.value = say(e) }
  finally { busy.value = false }
}
</script>

<template>
  <main class="door">
    <div class="paper">
      <h1>Quên mật khẩu</h1>
      <div v-if="sent" role="status">
        <p class="say">Nếu {{ sent }} có tài khoản, một link đang trên đường tới hộp thư đó. Link dùng được một lần, trong một giờ.</p>
        <p class="say">Năm phút nữa chưa thấy thì xem mục thư rác, xem lại email đã gõ đúng chưa, rồi xin lại. Chỉ link mới nhất dùng được.</p>
      </div>
      <p v-else class="say">Điền email bạn hay dùng để đăng nhập. Ảnh, thư và ghi chú vẫn nằm nguyên trong kho.</p>
      <form v-if="!sent" @submit.prevent="go">
        <label for="email">Email</label>
        <input id="email" v-model="email" class="field" type="email" required maxlength="254" autocomplete="email" inputmode="email">
        <p v-if="error" class="error" role="alert">{{ error }}</p>
        <button class="btn main go" :disabled="busy">{{ busy ? 'Đợi một chút' : 'Gửi link cho tôi' }}</button>
      </form>
      <p class="other"><button v-if="sent" type="button" @click="sent = ''">Xin lại link</button><NuxtLink to="/login">Về trang đăng nhập</NuxtLink></p>
    </div>
    <DoorDeco />
  </main>
</template>

<style scoped src="~/assets/css/door.css" />
