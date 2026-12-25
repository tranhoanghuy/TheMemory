<script setup lang="ts">
defineOptions({ inheritAttrs: false })
defineProps<{ on: boolean, mount?: boolean }>() // mount: khoanh quanh khung vuông
</script>

<template>
  <Transition :css="false" @enter="drawWax" @leave="fadeWax">
    <svg v-if="on" v-bind="$attrs" class="wax-mark" :viewBox="mount ? '0 0 100 100' : '0 0 100 70'" preserveAspectRatio="none" aria-hidden="true"><path :d="mount ? 'M22 14C44 6 80 8 90 22 97 42 95 72 86 86 62 95 24 94 12 82 4 60 6 30 26 10' : 'M9 12C30 3 78 3 92 11 97 28 96 50 90 61 66 68 28 67 9 60 3 44 4 22 13 9'" /></svg>
  </Transition>
</template>

<style scoped>
.wax-mark { pointer-events: none; } path { fill: none; stroke: var(--wax-line, #ff4a3d); stroke-linecap: round; }
</style>
