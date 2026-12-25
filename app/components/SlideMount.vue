<script setup lang="ts">
const props = defineProps<{ item: Slide, sharp?: boolean, bare?: boolean }>()
const win = computed(() => windowOf(props.item.w, props.item.h))
</script>

<template>
  <span class="mount" :class="{ sharp }" aria-hidden="true">
    <span class="win" :style="{ width: `calc(${win.w} * var(--mm))`, height: `calc(${win.h} * var(--mm))`, backgroundImage: `url(${item.blur})` }">
      <img v-if="!bare" :src="sharp ? item.hi : item.sm" alt="" crossorigin="anonymous" draggable="false" decoding="async">
    </span>
    <svg v-if="item.favorite" class="fav" viewBox="0 0 100 100"><path d="M22 14C44 6 80 8 90 22 97 42 95 72 86 86 62 95 24 94 12 82 4 60 6 30 26 10" /></svg>
    <span class="no" :data-text="item.no" />
    <span class="tiny" :data-text="caption(item)" />
  </span>
</template>

<style scoped>
.mount {
  position: relative; display: grid; place-items: center;
  width: var(--mount-size); height: var(--mount-size);
  background: var(--mount); color: var(--on-mount);
  border: 1px solid var(--mount-edge); border-radius: var(--radius-mount);
}
.win { display: block; overflow: hidden; background-size: cover; border-radius: var(--radius-frame); box-shadow: 0 0 0 1px var(--mount-edge); filter: var(--film-rest); }
.sharp .win { filter: none; }
.fav { position: absolute; inset: 7%; width: 86%; height: 86%; } .fav path { fill: none; stroke: var(--wax); stroke-width: 1.6; stroke-linecap: round; }
.win img { display: block; width: 100%; height: 100%; object-fit: cover; }
/* Chữ in li ti như khung slide thật: phải soi mới đọc được */
[data-text]::before { content: attr(data-text); }
.no, .tiny { position: absolute; line-height: 1; font-family: var(--font-ui); }
.no { top: calc(3.3 * var(--mm)); right: calc(4 * var(--mm)); font-size: calc(2.4 * var(--mm)); font-weight: 600; }
.tiny { bottom: calc(3.3 * var(--mm)); left: calc(4 * var(--mm)); font-size: calc(1.7 * var(--mm)); font-weight: 500; white-space: nowrap; }
</style>
