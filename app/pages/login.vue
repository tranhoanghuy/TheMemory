<script setup lang="ts">
useHead({ title: 'Đăng nhập' })
const me = useMe(), problem = useProblem()
const joining = computed(() => !!me.value?.signedIn && me.value.slot === undefined)
const fresh = ref(false), busy = ref(false), error = ref(''), confirm = ref(false), renewed = ref(false)
const email = useState('login-email', () => ''), password = ref(''), name = ref(me.value?.suggestedName ?? '')
const invite = ref<string>(), from = ref<string | null>(null)

onMounted(async () => {
  if (location.hash === '#mat-khau-moi') { renewed.value = true; history.replaceState(history.state, '', '/login') }
  try { invite.value = sessionStorage.getItem('invite') ?? undefined } catch { /* chế độ riêng tư */ }
  if (!invite.value) return
  fresh.value = true
  from.value = (await $fetch<{ from: string | null }>('/api/invite', { query: { token: invite.value } }).catch(() => ({ from: null }))).from
  if (!from.value) { error.value = messages.bad_invite!; forget() }
})
function forget() { invite.value = undefined; try { sessionStorage.removeItem('invite') } catch { /* chế độ riêng tư */ } }
async function go() {
  busy.value = true; error.value = ''
  try {
    if (joining.value) await $fetch('/api/auth/join', { method: 'POST', body: { name: name.value, invite: invite.value } })
    else if (fresh.value) {
      const r = await $fetch<{ confirm: boolean }>('/api/auth/signup', { method: 'POST', body: { email: email.value, password: password.value, name: name.value, invite: invite.value } })
      if (r.confirm) { confirm.value = true; return }
    }
    else await $fetch('/api/auth/login', { method: 'POST', body: { email: email.value, password: password.value } })
    const who = await loadMe()
    if (who.slot === undefined) { name.value = who.suggestedName ?? ''; return }
    forget()
    await navigateTo('/')
  }
  catch (e) {
    error.value = say(e)
    if (codeOf(e) === 'email_taken') fresh.value = false
    if (codeOf(e) === 'bad_invite') forget()
  }
  finally { busy.value = false }
}
const title = computed(() => from.value ? `${from.value} rủ bạn giữ kỷ niệm chung` : joining.value ? 'Mở kho cho hai đứa' : fresh.value ? 'Mở kho cho hai đứa' : 'Vào bàn soi phim')
const action = computed(() => busy.value ? 'Đợi một chút' : from.value ? `Vào kho với ${from.value}` : joining.value || fresh.value ? 'Mở kho kỷ niệm' : 'Đăng nhập')
</script>

<template>
  <main class="door">
    <div class="paper">
      <h1>{{ title }}</h1>
      <p v-if="!fresh && !joining && !renewed" class="tip">Nơi hai người giữ chung ảnh, video và thư của mình.</p>
      <p v-if="renewed" class="say" role="status">Đã đặt mật khẩu mới. Đăng nhập lại bằng mật khẩu đó nhé.</p>
      <p v-if="problem" class="error" role="alert">{{ problem }}</p>
      <div v-if="confirm" role="status"><p>Đã gửi thư tới {{ email }}. Mở thư, bấm đường dẫn xác nhận, rồi quay lại đây đăng nhập.</p><button type="button" class="btn main" @click="confirm = false; fresh = false">Tôi đã xác nhận</button></div>
      <form v-else @submit.prevent="go">
        <template v-if="fresh || joining">
          <label for="name">Người ấy gọi bạn là gì</label>
          <input id="name" v-model="name" class="field" required maxlength="40" autocomplete="nickname" aria-describedby="name-tip">
          <p id="name-tip" class="tip">Tên này hiện cạnh ghi chú, thư và trong link bạn chia sẻ.</p>
        </template>
        <template v-if="!joining">
          <label for="email">Email</label>
          <input id="email" v-model="email" class="field" type="email" required autocomplete="email" inputmode="email">
          <PassField id="password" v-model="password" label="Mật khẩu" :fresh="fresh" />
        </template>
        <p v-if="error" class="error" role="alert">{{ error }}</p>
        <button class="btn main go" :disabled="busy">{{ action }}</button>
      </form>
      <p v-if="!joining && !confirm" class="other">
        <NuxtLink v-if="!fresh" to="/quen-mat-khau">Quên mật khẩu</NuxtLink>
        <button type="button" @click="fresh = !fresh; error = ''">{{ fresh ? 'Đã có tài khoản, đăng nhập' : 'Chưa có tài khoản, mở kho mới' }}</button>
        <NuxtLink to="/demo">Xem bàn mẫu trước</NuxtLink>
      </p>
    </div>
    <DoorDeco />
  </main>
</template>

<style scoped src="~/assets/css/door.css" />
