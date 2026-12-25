<script setup lang="ts">
/** Ô mật khẩu có nút Hiện. fresh: mật khẩu sắp đặt, kèm quy tắc */
defineProps<{ id: string, label: string, fresh?: boolean }>()
const value = defineModel<string>({ required: true }), reveal = ref(false)
</script>

<template>
  <div>
    <label :for="id">{{ label }}</label>
    <div class="pass">
      <input :id="id" v-model="value" class="field" :type="reveal ? 'text' : 'password'" required :minlength="fresh ? 8 : undefined" maxlength="72" :autocomplete="fresh ? 'new-password' : 'current-password'" :aria-describedby="fresh ? `${id}-tip` : undefined">
      <button type="button" class="btn" :aria-pressed="reveal" @click="reveal = !reveal">Hiện</button>
    </div>
    <p v-if="fresh" :id="`${id}-tip`" class="tip">Từ 8 ký tự. Một câu dài dễ nhớ là tốt nhất.</p>
  </div>
</template>

<style scoped>
.pass { display: flex; gap: 8px; } .pass .field { flex: 1; min-width: 0; }
.tip { font: var(--text-small); color: var(--ink-soft); margin-top: 6px; }
</style>
