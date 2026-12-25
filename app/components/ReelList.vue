<script setup lang="ts">
defineProps<{ items: Slide[], names: string[], title: string, subtitle: string, together?: string, hidden: string | null }>()
defineEmits<{ open: [id: string] }>()
</script>

<template>
  <div class="list">
    <header><h1>{{ title }}</h1><p>{{ subtitle.replace('\n', ', ') }}</p><p v-if="together">{{ together }}</p></header>
    <ol>
      <li v-for="m in items" :key="m.id">
        <button type="button" :data-id="m.id" :style="{ aspectRatio: `${m.w} / ${m.h}`, maxWidth: `min(100%, calc(56vh * ${m.w / m.h}))`, backgroundImage: `url(${m.blur})`, visibility: hidden === m.id ? 'hidden' : undefined }" @click="$emit('open', m.id)">
          <img :src="m.sm" :width="m.w" :height="m.h" :alt="altOf(m)" crossorigin="anonymous" loading="lazy">
        </button>
        <div>
          <h2>{{ longDate(m.date) }}</h2>
          <p>{{ m.place }}</p>
          <div v-for="n in m.notes" :key="n.by" class="note"><h3>{{ names[n.by] }}</h3><p>{{ n.text }}</p></div>
        </div>
      </li>
    </ol>
  </div>
</template>

<style scoped>
.list { position: absolute; inset: 0; overflow-y: auto; padding: calc(88px + env(safe-area-inset-top)) var(--gutter) calc(110px + var(--nav) + env(safe-area-inset-bottom)); background: var(--table-light), var(--glass); }
header { margin-bottom: var(--s-6); } header p, li p { color: var(--ink-soft); }
li { display: grid; grid-template-columns: minmax(0, 1.4fr) minmax(0, 1fr); gap: var(--s-5); margin-bottom: var(--s-6); align-items: start; max-width: 1180px; }
button { display: block; width: 100%; padding: 0; border: 0; background-size: cover; cursor: pointer; justify-self: start; box-shadow: var(--lift-0); }
img { width: 100%; height: 100%; object-fit: cover; }
li h2 { font: var(--text-heading); letter-spacing: 0; }
li .note { margin-top: var(--s-3); } li .note h3 { font: var(--text-label); } li .note p { font: var(--text-note); color: var(--ink); overflow-wrap: anywhere; }
@media (max-width: 760px) { li { grid-template-columns: 1fr; gap: var(--s-3); } button { max-width: 100% !important; } }
</style>
