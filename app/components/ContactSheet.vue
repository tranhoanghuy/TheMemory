<script setup lang="ts">
// Bản in tiếp xúc: phim cắt thành từng đoạn, đặt cạnh nhau để tìm nhanh
const props = defineProps<{ items: Slide[], cols: number, picking: boolean, picked: Set<string>, hidden?: string | null, notes?: Record<string, string> }>()
const emit = defineEmits<{ open: [id: string], pick: [id: string, range: boolean] }>()
let timer = 0, held = false
function down(e: PointerEvent, id: string) {
  held = false
  if (e.pointerType !== 'touch' || props.picking) return
  timer = window.setTimeout(() => { held = true; navigator.vibrate?.(8); emit('pick', id, false) }, 420)
}
const cancel = () => clearTimeout(timer)
function click(e: MouseEvent, id: string) {
  cancel()
  if (held) { held = false; return }
  if (props.picking || e.ctrlKey || e.metaKey) emit('pick', id, e.shiftKey)
  else emit('open', id)
}
const day = (m: Slide) => m.date ? `${Number(m.date.slice(8, 10))}/${Number(m.date.slice(5, 7))}` : ''
const label = (m: Slide, i: number) => props.notes?.[m.id] ?? (i === 0 || day(m) !== day(props.items[i - 1]!) ? day(m) : '')
function key(e: KeyboardEvent, i: number) {
  const step = ({ ArrowLeft: -1, ArrowRight: 1, ArrowUp: -props.cols, ArrowDown: props.cols } as Record<string, number>)[e.key]
  if (!step) return
  const all = [...document.querySelectorAll<HTMLElement>('.tile')], at = all.indexOf(e.currentTarget as HTMLElement)
  void i
  if (all[at + step]) { e.preventDefault(); all[at + step]!.focus() }
}
</script>

<template>
  <ul class="cut" :style="{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }">
    <li v-for="(m, i) in items" :key="m.id">
      <button
        type="button" class="tile" :data-id="m.id" :aria-pressed="picking ? picked.has(m.id) : undefined" :aria-label="`Tấm ${m.no}. ${altOf(m)}. ${caption(m)}${m.favorite ? ', yêu thích' : ''}${m.notes.length ? ', có ghi chú' : ''}${m.marks?.length ? `, dấu ${m.marks.map(k => markName(k.mark).toLowerCase()).join(' và ')}` : ''}${m.talk ? `, ${m.talk} bình luận` : ''}${notes?.[m.id] ? `, ${notes[m.id]}` : ''}`" :class="{ on: picked.has(m.id) }"
        @pointerdown="down($event, m.id)" @pointerup="cancel" @pointercancel="cancel" @pointermove="$event.pointerType === 'touch' && Math.abs($event.movementY) > 3 && cancel()" @contextmenu="picking && $event.preventDefault()" @click="click($event, m.id)" @keydown="key($event, i)"
      >
        <span class="shot" :style="{ visibility: hidden === m.id ? 'hidden' : undefined }"><img :src="m.sm" alt="" loading="lazy" decoding="async" crossorigin="anonymous" draggable="false"></span>
        <span class="code"><b :data-text="m.no" /><span :data-text="label(m, i)" /><em v-if="m.marks?.length || m.talk"><MarkGlyph v-for="k in m.marks" :key="k.by" :kind="k.mark" class="tiny" /><b v-if="m.talk" :data-text="`${m.talk} lời`" /></em><i v-if="m.notes.length" title="Có ghi chú" /></span>
        <span v-if="picking" class="tick" :class="{ yes: picked.has(m.id) }" aria-hidden="true"><svg v-if="picked.has(m.id)" viewBox="0 0 16 16"><path d="M3 8.5 6.5 12 13 4.5" /></svg></span>
        <WaxMark :on="m.favorite" class="wax" />
      </button>
    </li>
  </ul>
</template>

<style scoped>
.cut { display: grid; gap: 7px 0; }
.tile { --p: 9px; position: relative; display: block; width: 100%; height: var(--tile-h); padding: 13px 2px 20px; border: 0; cursor: pointer; background: repeating-linear-gradient(90deg, transparent 0 4px, var(--perf-light) 4px calc(4px + 5px), transparent calc(4px + 5px) 14px) 0 3px / 100% 6px no-repeat, var(--film); color: var(--film-code); -webkit-touch-callout: none; user-select: none; -webkit-user-select: none; touch-action: pan-y; }
.shot { display: block; position: relative; height: 100%; overflow: hidden; border-radius: 1px; }
/* Giữ đúng tỉ lệ ảnh: phần thừa là nền phim đen, như bản in tiếp xúc thật */
.shot img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: contain; }
.code { position: absolute; left: 5px; right: 5px; bottom: 3px; display: flex; gap: 6px; align-items: center; font: var(--text-code); font-size: .6875rem; line-height: 14px; font-variant-numeric: tabular-nums; }
[data-text]::before { content: attr(data-text); }
.code b { font-weight: 500; } .code span { font-weight: 700; color: #F4EDE6; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.code i { margin-left: auto; width: 14px; height: 4px; border-radius: 2px; background: #F2CD6B; transform: rotate(-8deg); }
.code em { display: flex; gap: 4px; margin-left: auto; flex: none; font-style: normal; color: #F4EDE6; } .code em + i { margin-left: 0; } .code .tiny { width: 13px; height: 13px; stroke-width: 3; } .on .code em { color: #15110F; }
.tile:focus-visible { box-shadow: 0 0 0 2px #fff, 0 0 0 5px var(--ink); z-index: 1; }
.tile.on { background-color: #F4EDE6; background-image: none; color: #5b3a10; } .on .code span { color: #15110F; }
.tick { position: absolute; right: 6px; top: 16px; width: 22px; height: 22px; border: 2px solid #fff; border-radius: 3px; background: rgb(20 17 15 / .6); } .tick.yes { background: #15110F; } .tick svg { display: block; fill: none; stroke: #fff; stroke-width: 2.4; }
/* Yêu thích: khoanh bút sáp, như người ta chọn ảnh trên bản in tiếp xúc */
.wax { position: absolute; inset: 6px 0 12px; width: 100%; height: calc(100% - 18px); stroke-width: 5; } .wax :deep(path) { vector-effect: non-scaling-stroke; }
.tick { z-index: 1; }
</style>
