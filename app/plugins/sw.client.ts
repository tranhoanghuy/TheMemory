export default defineNuxtPlugin(() => {
  if (import.meta.dev || !('serviceWorker' in navigator)) return
  const go = () => { navigator.serviceWorker.register(`/sw.js?v=${useRuntimeConfig().app.buildId}`).catch(e => console.warn('sw', e)) }
  if (document.readyState === 'complete') go() // không tranh mạng với ảnh trên bàn
  else addEventListener('load', go)
})
