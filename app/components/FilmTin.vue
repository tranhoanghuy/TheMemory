<script setup lang="ts">
// Hộp phim. shut đổi thì diễn cảnh đóng hoặc mở; bấm vào để bỏ qua.
const props = defineProps<{ opensOn: string, shut: boolean, stage?: boolean }>() // stage: chừa chỗ cho nắp và cuộn phim
const emit = defineEmits<{ settled: [] }>()
const root = useTemplateRef<HTMLElement>('root')
const OFF = 'translateY(-40px) rotate(-8deg)', IN = 'translateX(-190px)'
let acts: Animation[] = []
watch(() => props.shut, async (shut) => {
  if (!root.value || matchMedia('(prefers-reduced-motion: reduce)').matches) return emit('settled')
  const run = (part: string, frames: Keyframe[], delay: number, duration: number, easing: string) => root.value!.querySelector(part)!.animate(frames, { delay, duration, easing, fill: 'both' })
  acts = shut
    ? [
        run('.strip', [{ transform: 'none' }, { transform: IN }], 60, 540, 'cubic-bezier(.5,0,.3,1)'),
        run('.cap', [{ transform: OFF }, { transform: 'none' }], 560, 230, 'cubic-bezier(.6,0,.9,.5)'),
        run('.body', [{ transform: 'none' }, { transform: 'translateY(2px) scaleY(.985)' }, { transform: 'none' }], 780, 130, 'ease-out'),
        run('.band', [{ transform: 'scaleX(0)' }, { transform: 'none' }], 890, 380, 'cubic-bezier(.4,0,.2,1)'),
      ]
    : [
        run('.band', [{ transform: 'none', opacity: 1 }, { transform: 'scaleX(.12)', opacity: 1, offset: 0.85 }, { transform: 'scaleX(0)', opacity: 0 }], 40, 340, 'cubic-bezier(.5,0,.6,1)'),
        run('.cap', [{ transform: 'none' }, { transform: OFF }], 340, 240, 'cubic-bezier(.2,.7,.3,1)'),
        run('.strip', [{ transform: IN }, { transform: 'none' }], 500, 460, 'cubic-bezier(.2,.7,.2,1)'),
      ]
  // Tiếng và rung gắn với đúng lúc chạm; bỏ qua cảnh thì chạm ngay
  if (shut) acts[1]!.finished.then(() => { sound('cap'); buzz(12) }, () => {})
  else sound('peel', 40)
  await Promise.allSettled(acts.map(a => a.finished))
  acts.forEach(a => a.cancel()); acts = []
  emit('settled')
}, { flush: 'post' })
defineExpose({ skip: () => acts.forEach(a => a.finish()) })
</script>

<template>
  <div ref="root" class="tin" :class="{ shut, stage }" aria-hidden="true">
    <div v-if="stage" class="slot"><div class="strip"><i v-for="n in 3" :key="n" /></div></div>
    <div class="body"><span>{{ opensOn.slice(8) }}.{{ opensOn.slice(5, 7) }}</span><span>{{ opensOn.slice(0, 4) }}</span><b class="band" /></div>
    <b class="cap" /><b class="foot" />
  </div>
</template>

<style scoped>
.tin { position: relative; width: 112px; height: 132px; margin-left: 4px; }
.tin.stage { margin: 60px auto 14px; left: -76px; }
.body { position: absolute; inset: 0; padding: 44px 0 0 12px; background: linear-gradient(90deg, #0d0b0a, #3a322d 28%, #15110F 62%, #0d0b0a); color: #F4EDE6; font: var(--text-heading); line-height: 1.15; font-variant-numeric: tabular-nums; transform-origin: bottom; }
.body, .cap, .foot, .strip { box-shadow: 0 0 0 1px var(--film-rim); } .strip { box-shadow: inset 0 0 0 1px var(--film-rim); }
.body span { display: block; }
/* nắp trên, nắp dưới, và dải băng niêm phong */
.cap, .foot { position: absolute; left: -4px; right: -4px; height: 9px; background: linear-gradient(90deg, #1d1815, #4a403a 28%, #2a2420 62%, #1d1815); } .cap { top: -5px; transform: translateY(-40px) rotate(-8deg); } .foot { bottom: -5px; }
.band { position: absolute; left: 0; right: 0; top: 18px; height: 14px; background: var(--seal); transform: scaleX(0); transform-origin: left; }
.shut .cap, .shut .band { transform: none; }
/* Phim ra vào qua khe bên phải hộp */
.slot { position: absolute; left: 104px; top: 22px; width: 196px; height: 92px; overflow: hidden; }
.strip { display: flex; gap: 4px; align-items: center; width: 186px; height: 92px; padding: 0 6px 0 12px; background: repeating-linear-gradient(90deg, transparent 0 5px, var(--perf-light) 5px 11px, transparent 11px 17px) 0 6px / 100% 7px no-repeat, repeating-linear-gradient(90deg, transparent 0 5px, var(--perf-light) 5px 11px, transparent 11px 17px) 0 79px / 100% 7px no-repeat, var(--film); }
.strip i { flex: 1; height: 54px; background: linear-gradient(160deg, #8a5a34, #3f2a1d); } .strip i:nth-child(2) { background: linear-gradient(200deg, #b07a46, #54382a); }
.shut .strip { transform: translateX(-190px); }
</style>
