<script setup lang="ts">
// Có thư tới ngày mà mình chưa mở. short: chỗ hẹp thì chỉ hiện con số, câu đầy đủ dành cho trình đọc màn hình.
defineProps<{ short?: boolean }>()
const me = useMe(), n = computed(() => me.value?.letters ?? 0)
</script>

<template>
  <span v-if="n && short" class="due"><i aria-hidden="true">{{ n }}</i><span class="sr-only">, {{ n }} lá đã mở được</span></span>
  <span v-else-if="n">, {{ n }} lá mở được</span>
</template>

<style scoped>
.due i { display: inline-block; min-width: 20px; margin-left: 5px; padding: 0 5px; border-radius: 1px; background: var(--wax); color: var(--on-wax); font: var(--text-label); font-size: .8125rem; line-height: 20px; text-align: center; font-variant-numeric: tabular-nums; }
</style>
