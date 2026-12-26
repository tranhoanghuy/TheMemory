<script setup lang="ts">
import type { PlanSheet, SheetDialog, UndoNotice, UploadGate } from '#components'
import type { Plan, ReelInfo } from '#shared/types/api'

useHead({ title: 'Chuyến đi' })
const router = useRouter(), api = useApi(), { arrivals } = useUploads()
const gate = useTemplateRef<InstanceType<typeof UploadGate>>('gate'), notice = useTemplateRef<InstanceType<typeof UndoNotice>>('notice'), sheet = useTemplateRef<InstanceType<typeof SheetDialog>>('sheet')
const { data: reels, error, refresh } = await useAsyncData<ReelInfo[]>('reels', () => api<ReelInfo[]>('/api/reels'))
const { data: plans, error: noPlans, refresh: again } = await useAsyncData<Plan[]>('plans', () => api<Plan[]>('/api/plans'))
const planSheet = useTemplateRef<InstanceType<typeof PlanSheet>>('planSheet')
const wait = (p: Plan) => p.wait > 0 ? `Còn ${p.wait} ngày` : p.wait ? 'Đã về, đang chờ ảnh' : 'Đang đi, chưa có ảnh'
let timer = 0
watch(arrivals, () => { clearTimeout(timer); timer = window.setTimeout(() => { void refresh(); void again() }, 900) })
onBeforeUnmount(() => clearTimeout(timer))

/** Đã được đặt tên, hoặc kéo dài từ hai ngày, thì coi là một chuyến. Buổi lẻ xếp phía dưới; đặt tên thì lên trên. */
const isTrip = (r: ReelInfo) => !!r.title || r.first?.slice(0, 10) !== r.last?.slice(0, 10)
const dated = computed(() => (reels.value ?? []).filter(r => r.kind === 'auto'))
const groups = computed(() => [{ name: 'Chuyến đi', list: dated.value.filter(isTrip) }, { name: 'Những buổi khác', list: dated.value.filter(r => !isTrip(r)) }])

const naming = ref<ReelInfo | null>(null), name = ref(''), busy = ref(false)
async function save() {
  busy.value = true
  try { await $fetch(`/api/reels/${naming.value!.id}`, { method: 'PATCH', body: { title: name.value } }); await refresh(); sheet.value?.close(); notice.value?.show('Đã đặt tên') }
  catch (e) { notice.value?.show(say(e)) }
  finally { busy.value = false }
}
</script>

<template>
  <main class="page">
    <header class="head"><h1>Chuyến đi</h1><button type="button" class="btn" @click="planSheet?.open()">Lên chuyến mới</button></header>
    <section v-if="plans?.length" class="soon">
      <h2>Sắp tới</h2>
      <ul><li v-for="p in plans" :key="p.id"><FilmTin :opens-on="p.starts" shut /><div><strong>{{ p.title }}</strong><span class="soft">{{ dateRange(p.starts, p.ends) }}</span><b>{{ wait(p) }}</b><button type="button" class="link" :aria-label="`Sửa chuyến ${p.title}`" @click="planSheet?.open(p)">Sửa</button></div></li></ul>
    </section>
    <p v-else-if="noPlans" class="soft">Chưa tải được chuyến sắp tới. <button type="button" class="link" @click="again()">Thử lại</button></p>
    <div v-if="error" class="none"><p>{{ say(error) }}</p><button type="button" class="btn" @click="refresh()">Tải lại</button></div>
    <div v-else-if="!dated.length" class="none"><p>Chưa có chuyến nào. Thêm ảnh của một chuyến đi, web sẽ tự gom theo ngày và nơi chụp.</p><button type="button" class="btn main" @click="gate?.pick()">Thêm ảnh</button></div>
    <template v-else>
      <section v-for="(g, i) in groups" :key="g.name" :class="{ small: i }">
        <h2 v-if="i && g.list.length">{{ g.name }}</h2>
        <p v-if="!i && !g.list.length" class="none soft">Chưa có chuyến nào dài từ hai ngày. Đặt tên cho một buổi bên dưới thì buổi đó cũng thành một chuyến.</p>
        <ul>
          <li v-for="r in g.list" :key="r.id">
            <NuxtLink :to="`/chuyen-di/${r.id}`" :aria-label="[reelTitle(r), reelWhen(r), countOf(r)].filter(Boolean).join(', ')">
              <span class="cover"><img :src="r.cover" alt="" loading="lazy" decoding="async" crossorigin="anonymous"></span>
              <strong>{{ reelTitle(r) }}</strong><span class="soft">{{ [reelWhen(r), countOf(r)].filter(Boolean).join(', ') }}</span>
            </NuxtLink>
            <button v-if="!r.title" type="button" class="link" :aria-label="`Đặt tên cho ${reelTitle(r)}`" @click="naming = r; name = r.place ? `Đi ${r.place}`.slice(0, 40) : ''; sheet?.open()">Đặt tên</button>
          </li>
        </ul>
      </section>
    </template>
    <SheetDialog ref="sheet" title="Đặt tên chuyến đi">
      <form @submit.prevent="save"><label for="trip-name">Tên</label><input id="trip-name" v-model="name" class="field" maxlength="40" required placeholder="Đi Huế" autocomplete="off"><button class="btn main save" :disabled="busy">Lưu tên</button></form>
    </SheetDialog>
    <PlanSheet ref="planSheet" @saved="(text, undo) => { void again(); notice?.show(text, undo) }" />
    <UploadGate ref="gate" /><UploadTray @see="router.push(`/chuyen-di/${$event}`)" /><UndoNotice ref="notice" />
    <MainNav :calm="!dated.length" @add="gate?.pick()" />
  </main>
</template>

<style scoped>
.head { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 12px; margin-bottom: 24px; } h2 { font: var(--text-heading); margin-bottom: 16px; }
section { margin-bottom: 52px; }
ul { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 300px), 1fr)); gap: 32px 24px; } .small ul { grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 20px 12px; }
a { display: block; } a strong { display: block; margin-top: 10px; font: var(--text-heading); overflow-wrap: anywhere; } .small strong { font: var(--text-label); }
.cover { display: block; aspect-ratio: 3 / 2; background: var(--film); box-shadow: var(--lift-0); overflow: hidden; } .cover img { width: 100%; height: 100%; object-fit: cover; }
@media (hover: hover) { a:hover strong { text-decoration: underline; text-underline-offset: 4px; } }
.soon ul { grid-template-columns: repeat(auto-fill, minmax(min(100%, 320px), 1fr)); } .soon li { display: flex; gap: 20px; align-items: center; } .soon li > div:last-child { min-width: 0; } .soon strong { display: block; font: var(--text-heading); overflow-wrap: anywhere; } .soon span, .soon b { display: block; } .soon b { font: var(--text-label); margin-top: 6px; }
.soft { color: var(--ink-soft); font: var(--text-small); }
.none { display: flex; flex-direction: column; align-items: flex-start; gap: 14px; max-width: 46ch; }
.save { margin-top: 16px; }
</style>
