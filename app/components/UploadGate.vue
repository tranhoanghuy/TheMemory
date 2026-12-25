<script setup lang="ts">
// Cửa nhận ảnh: thả vào bất kỳ đâu, dán, hoặc bấm nút để chọn
const up = useUploads()
const input = useTemplateRef<HTMLInputElement>('input'), folder = useTemplateRef<HTMLInputElement>('folder')
const over = ref(false)
let depth = 0
const has = (e: DragEvent) => [...e.dataTransfer?.types ?? []].includes('Files')
function enter(e: DragEvent) { if (has(e)) { depth++; over.value = true } }
function leave(e: DragEvent) { if (has(e) && --depth <= 0) { depth = 0; over.value = false } }
function hover(e: DragEvent) { if (has(e)) { e.preventDefault(); e.dataTransfer!.dropEffect = 'copy' } }
/** Thả cả thư mục cũng được */
async function walk(entry: FileSystemEntry): Promise<Loose[]> {
  if (entry.isFile) return [{ path: entry.fullPath, file: await new Promise<File>((ok, no) => (entry as FileSystemFileEntry).file(ok, no)) }]
  const reader = (entry as FileSystemDirectoryEntry).createReader(), all: Loose[] = []
  for (;;) {
    const part = await new Promise<FileSystemEntry[]>((ok, no) => reader.readEntries(ok, no))
    if (!part.length) return all.filter(({ file }) => !file.name.startsWith('.') && file.name !== 'Thumbs.db')
    for (const e of part) all.push(...await walk(e))
  }
}
async function drop(e: DragEvent) {
  if (!has(e)) return
  e.preventDefault(); depth = 0; over.value = false
  const entries = [...e.dataTransfer!.items].map(i => i.webkitGetAsEntry()).filter(v => !!v), plain = [...e.dataTransfer!.files]
  void up.add(entries.length ? (await Promise.all(entries.map(walk))).flat() : plain)
}
function paste(e: ClipboardEvent) {
  const list = [...e.clipboardData?.files ?? []]
  if (list.length) { e.preventDefault(); void up.add(list) }
}
function picked(el: HTMLInputElement) { void up.add([...el.files ?? []].filter(f => !f.name.startsWith('.') && f.name !== 'Thumbs.db')); el.value = '' }
const events = { dragenter: enter, dragleave: leave, dragover: hover, drop, paste } as Record<string, (e: never) => void>
onMounted(() => { for (const [k, f] of Object.entries(events)) addEventListener(k, f as EventListener); void up.restore().then(takeInbox).then((l) => { if (l.length) void up.add(l) }) })
onBeforeUnmount(() => { for (const [k, f] of Object.entries(events)) removeEventListener(k, f as EventListener) })
defineExpose({ pick: () => input.value?.click(), pickFolder: () => folder.value?.click() })
</script>

<template>
  <input ref="input" type="file" multiple hidden accept="image/jpeg,image/png,image/webp,image/heic,image/heif,.heic,.heif,video/mp4,video/quicktime,.mov,.zip" @change="picked(input!)">
  <input ref="folder" type="file" webkitdirectory hidden @change="picked(folder!)">
  <div v-if="over" class="over"><p>Thả ảnh, video xuống bàn</p></div>
</template>

<style scoped>
.over { position: fixed; inset: 0; z-index: var(--z-notice); pointer-events: none; display: grid; place-items: center; background: color-mix(in srgb, var(--glass) 82%, transparent); outline: 4px dashed var(--ink); outline-offset: -20px; }
.over p { font: var(--text-display); font-stretch: var(--wdth-title); text-align: center; padding: 0 32px; }
</style>
