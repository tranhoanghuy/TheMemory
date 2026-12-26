<script setup lang="ts">
import type { MarkKind } from '#shared/types/api'

defineProps<{ kind: MarkKind }>()
</script>

<template>
  <svg class="glyph" viewBox="0 0 24 24" aria-hidden="true"><path :d="MARKS.find(m => m.kind === kind)!.d" /></svg>
</template>

<style scoped>
.glyph { width: 24px; height: 24px; flex: none; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
</style>
