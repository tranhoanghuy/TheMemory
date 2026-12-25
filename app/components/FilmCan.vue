<script setup lang="ts">
import type { LetterInfo } from '#shared/types/api'
// Hộp phim dán kín: chỉ thấy ngày mở và người viết
defineProps<{ letter: LetterInfo, from: string }>()
</script>

<template>
  <div class="can">
    <div class="tin" aria-hidden="true"><span>{{ letter.opensOn.slice(8) }}.{{ letter.opensOn.slice(5, 7) }}</span><span>{{ letter.opensOn.slice(0, 4) }}</span></div>
    <p><strong>{{ longDate(letter.opensOn) }}</strong><br>Từ {{ from }}, {{ letter.days ? `còn ${letter.days} ngày` : 'tới ngày mở rồi' }}</p>
    <slot />
  </div>
</template>

<style scoped>
.can { width: 156px; } .can p { margin: 12px 0; font: var(--text-small); } .can strong { font: var(--text-label); }
.tin { position: relative; width: 112px; height: 132px; margin-left: 4px; padding: 44px 0 0 12px; background: linear-gradient(90deg, #0d0b0a, #3a322d 28%, #15110F 62%, #0d0b0a); color: #F4EDE6; font: var(--text-heading); line-height: 1.15; font-variant-numeric: tabular-nums; }
.tin span { display: block; position: relative; }
/* nắp trên, nắp dưới, và dải băng niêm phong */
.tin::before { content: ''; position: absolute; inset: -5px -4px; border: solid #2a2420; border-width: 9px 0; }
.tin::after { content: ''; position: absolute; left: 0; right: 0; top: 18px; height: 14px; background: var(--wax); }
</style>
