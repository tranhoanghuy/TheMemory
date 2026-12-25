<script setup lang="ts">
// Tráng phim: phần đã gửi hiện dương bản, phần còn lại vẫn là âm bản
defineProps<{ job: Job }>()
</script>

<template>
  <span class="dev" :class="{ blank: !job.preview, stuck: job.state === 'failed' }" role="progressbar" :aria-valuenow="percent(job)" aria-valuemin="0" aria-valuemax="100" :aria-label="`Đang thêm ${job.name}`">
    <template v-if="job.preview">
      <img :src="job.preview" alt="" class="neg">
      <img :src="job.preview" alt="" :style="{ clipPath: `inset(0 ${100 - percent(job)}% 0 0)` }">
    </template>
    <i v-if="percent(job) < 100" :style="{ left: `${percent(job)}%` }" />
  </span>
</template>

<style scoped>
.dev { position: relative; display: block; overflow: hidden; background: #3a2417; border-radius: var(--radius-frame); }
.dev img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; transition: clip-path 180ms linear; }
.neg { filter: invert(1) sepia(.75) saturate(1.5) hue-rotate(-18deg) brightness(.8); }
.dev i { position: absolute; top: 0; bottom: 0; width: 2px; margin-left: -1px; background: var(--film-code); transition: left 180ms linear; }
.stuck img:not(.neg) { opacity: .4; }
</style>
