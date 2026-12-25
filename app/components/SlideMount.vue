<script setup lang="ts">
const props = defineProps<{ item: Slide, sharp?: boolean, bare?: boolean, tag?: string, big?: boolean }>() // tag: chữ đọc được bằng mắt thường; big: khung kiểu điện thoại
const win = computed(() => windowOf(props.item.w, props.item.h, props.big))
</script>

<template>
  <span class="mount" :class="{ sharp }" aria-hidden="true">
    <span class="leak" :style="{ width: `calc(${win.w + 7} * var(--mm))`, height: `calc(${win.h + 7} * var(--mm))`, backgroundImage: `linear-gradient(var(--leak-wash), var(--leak-wash)), url(${item.blur})` }" />
    <span class="win" :style="{ width: `calc(${win.w} * var(--mm))`, height: `calc(${win.h} * var(--mm))`, backgroundImage: `url(${item.blur})` }">
      <img v-if="!bare" :src="sharp ? item.hi : item.sm" alt="" crossorigin="anonymous" draggable="false" decoding="async">
    </span>
    <svg v-if="item.favorite" class="fav" viewBox="0 0 100 100"><path d="M22 14C44 6 80 8 90 22 97 42 95 72 86 86 62 95 24 94 12 82 4 60 6 30 26 10" /></svg>
    <span class="no" :data-text="item.no" />
    <span v-if="!big" class="tiny" :class="{ aside: tag }" :data-text="caption(item)" /><span v-if="tag" class="tiny tag" :class="{ big }" :data-text="tag" :style="big && { bottom: `calc(${(50 - win.h) / 4 - 1.6} * var(--mm))` }" />
  </span>
</template>

<style scoped>
.mount {
  position: relative; display: grid; place-items: center;
  width: var(--mount-size); height: var(--mount-size);
  background: var(--grain), var(--mount); box-shadow: inset 0 0 0 calc(.5 * var(--mm)) var(--press-hi), inset 0 0 calc(2 * var(--mm)) var(--press-lo); color: var(--on-mount);
  border: 1px solid var(--mount-edge); border-radius: var(--radius-mount);
}
/* Ánh đèn lọt quanh mép ô cửa, mang sắc của chính tấm ảnh */
.leak { position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%); background-size: 100% 100%; opacity: var(--leak); mask: linear-gradient(90deg, transparent, #000 14%, #000 86%, transparent), linear-gradient(transparent, #000 18%, #000 82%, transparent); mask-composite: intersect; }
.win { position: relative; display: block; overflow: hidden; background-size: cover; border-radius: var(--radius-frame); box-shadow: 0 0 0 1px var(--mount-edge); filter: var(--film-rest); }
.sharp .win { filter: none; }
.fav { position: absolute; inset: 7%; width: 86%; height: 86%; } .fav path { fill: none; stroke: var(--wax); stroke-width: 1.6; stroke-linecap: round; }
.win img { display: block; width: 100%; height: 100%; object-fit: cover; }
/* Chữ in li ti như khung slide thật: phải soi mới đọc được */
[data-text]::before { content: attr(data-text); }
.no, .tiny { position: absolute; line-height: 1; font-family: var(--font-ui); }
.no { top: calc(3.3 * var(--mm)); right: calc(4 * var(--mm)); font-size: calc(2.4 * var(--mm)); font-weight: 600; }
.tiny { bottom: calc(3.3 * var(--mm)); left: calc(4 * var(--mm)); font-size: calc(1.7 * var(--mm)); font-weight: 500; white-space: nowrap; }
.tag { font-size: calc(2.8 * var(--mm)); } .tag.big { left: calc(2.4 * var(--mm)); font-size: calc(3.2 * var(--mm)); }
.aside { left: auto; right: calc(4 * var(--mm)); max-width: calc(32 * var(--mm)); overflow: hidden; text-overflow: ellipsis; line-height: 1.3; }
</style>
