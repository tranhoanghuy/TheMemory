<script setup lang="ts">
import type { SheetDialog } from '#components'

const sheet = useTemplateRef<InstanceType<typeof SheetDialog>>('sheet')
const ids = ref<string[]>([]), title = ref(''), days = ref(7), link = ref(''), busy = ref(false), error = ref(''), copied = ref(false)
function open(list: string[], name = '') { ids.value = list; title.value = name; link.value = error.value = ''; copied.value = false; sheet.value?.open() }
async function make() {
  busy.value = true; error.value = ''
  try { link.value = `${location.origin}/xem#${(await $fetch<{ token: string }>('/api/shares', { method: 'POST', body: { ids: ids.value, title: title.value, days: Number(days.value) } })).token}` }
  catch (e) { error.value = say(e) }
  finally { busy.value = false }
}
async function copy() { try { await navigator.clipboard.writeText(link.value); copied.value = true } catch { error.value = 'Máy không cho chép tự động. Bôi đen đường dẫn rồi chép tay.' } }
defineExpose({ open })
</script>

<template>
  <SheetDialog ref="sheet" :title="`Chia sẻ ${ids.length} tấm`">
    <form v-if="!link" @submit.prevent="make">
      <p>Ai có link đều xem được những tấm này. Ghi chú, nơi chụp và vị trí GPS không đi kèm. Video chỉ hiện vài khung hình.</p>
      <label for="share-title">Tên người xem sẽ thấy</label>
      <input id="share-title" v-model="title" class="field" maxlength="80" required autocomplete="off">
      <label for="share-days">Link dùng được trong</label>
      <select id="share-days" v-model="days" class="field"><option :value="1">1 ngày</option><option :value="7">7 ngày</option><option :value="30">30 ngày</option></select>
      <button class="btn main go" :disabled="busy || !title.trim()">{{ busy ? 'Đang tạo link' : 'Tạo link chia sẻ' }}</button>
    </form>
    <template v-else>
      <label for="share-link">Chép link ngay, vì sau khi đóng sẽ không xem lại được</label>
      <input id="share-link" class="field" readonly :value="link" @focus="($event.target as HTMLInputElement).select()">
      <button type="button" class="btn main go" @click="copy">{{ copied ? 'Đã chép' : 'Chép link' }}</button>
      <p class="soft">Muốn ngừng chia sẻ, vào Cài đặt rồi thu hồi link.</p>
    </template>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
  </SheetDialog>
</template>

<style scoped>
.go { margin-top: 20px; } .soft { color: var(--ink-soft); font: var(--text-small); margin-top: 14px; }
</style>
