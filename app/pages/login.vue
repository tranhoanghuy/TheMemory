<script setup lang="ts">
import { memories } from '~/data/reel'

const deco = [memories[8]!, memories[0]!, memories[13]!]
useHead({ title: 'Đăng nhập' })
const me = useMe(), problem = useProblem()
const joining = computed(() => !!me.value?.signedIn && me.value.slot === undefined)
const fresh = ref(false), busy = ref(false), error = ref(''), confirm = ref(false), reveal = ref(false)
const email = ref(''), password = ref(''), name = ref(me.value?.suggestedName ?? '')
const invite = ref<string>(), from = ref<string | null>(null)

onMounted(async () => {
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
          <label for="password">Mật khẩu</label>
          <div class="pass">
            <input id="password" v-model="password" class="field" :type="reveal ? 'text' : 'password'" required :minlength="fresh ? 8 : undefined" maxlength="72" :autocomplete="fresh ? 'new-password' : 'current-password'" :aria-describedby="fresh ? 'tip' : undefined">
            <button type="button" class="btn" :aria-pressed="reveal" @click="reveal = !reveal">Hiện</button>
          </div>
          <p v-if="fresh" id="tip" class="tip">Từ 8 ký tự. Một câu dài dễ nhớ là tốt nhất.</p>
        </template>
        <p v-if="error" class="error" role="alert">{{ error }}</p>
        <button class="btn main go" :disabled="busy">{{ action }}</button>
      </form>
      <p v-if="!joining && !confirm" class="other">
        <button type="button" @click="fresh = !fresh; error = ''">{{ fresh ? 'Đã có tài khoản, đăng nhập' : 'Chưa có tài khoản, mở kho mới' }}</button>
        <NuxtLink to="/demo">Xem bàn mẫu trước</NuxtLink>
      </p>
    </div>
    <div class="deco film-scale" aria-hidden="true"><span v-for="(m, i) in deco" :key="m.id" :class="`d${i}`"><SlideMount :item="m" :sharp="i === 1" /></span></div>
  </main>
</template>

<style scoped>
.door { min-height: 100dvh; display: grid; grid-template-columns: minmax(0, 460px) 1fr; background: var(--table-light), var(--glass); padding: var(--gutter); align-items: center; }
h1 { font: var(--text-display); font-stretch: var(--wdth-title); margin-bottom: 28px; text-wrap: balance; overflow-wrap: anywhere; font-size: clamp(2rem, 1.5rem + 2vw, 3.25rem); }
.pass { display: flex; gap: 8px; } .pass .field { flex: 1; min-width: 0; }
.tip { font: var(--text-small); color: var(--ink-soft); margin-top: 6px; }
.go { width: 100%; margin-top: 24px; }
.other { margin-top: 20px; display: flex; flex-wrap: wrap; gap: 0 20px; }
.other > * { min-height: 44px; display: inline-flex; align-items: center; border: 0; background: none; padding: 0; color: inherit; font: var(--text-label); text-decoration: underline; text-underline-offset: 4px; cursor: pointer; }
.deco { --mm: clamp(3.4px, .42vw, 6.4px); position: relative; height: 80vh; align-self: center; }
.deco span { position: absolute; border-radius: var(--radius-mount); box-shadow: var(--lift-1); } .deco span span { position: static; box-shadow: none; }
.d0 { left: 16%; top: 4%; transform: rotate(-2.6deg); } .d1 { left: 47%; top: 30%; transform: rotate(1.8deg); } .d2 { left: 13%; top: 56%; transform: rotate(1.1deg); }
@media (max-width: 1023px) { .door { grid-template-columns: 1fr; } .deco { display: none; } }
</style>
