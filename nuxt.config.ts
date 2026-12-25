import tailwindcss from '@tailwindcss/vite'

// Chạy trước khi vẽ: chọn đèn phòng và độ dài phần mở đầu, tránh nháy sai giao diện
const boot = `(()=>{const r=document.documentElement;let t,i;try{t=localStorage.getItem('light');i=localStorage.getItem('intro')}catch{}
if(t?t==='dark':matchMedia('(prefers-color-scheme: dark)').matches)r.dataset.theme='dark';if(i)r.dataset.intro='short'})()`

export default defineNuxtConfig({
  compatibilityDate: '2026-12-01',
  devtools: { enabled: false },
  css: ['~/assets/css/main.css'],
  vite: { plugins: [tailwindcss()] },
  app: {
    head: {
      htmlAttrs: { lang: 'vi' },
      viewport: 'width=device-width, initial-scale=1, viewport-fit=cover',
      script: [{ innerHTML: boot, tagPosition: 'head' }],
      meta: [{ name: 'robots', content: 'noindex, nofollow' }, { name: 'theme-color', content: '#EDF1F0' }],
      link: [{ rel: 'manifest', href: '/manifest.webmanifest' }, { rel: 'icon', type: 'image/png', href: '/icon-192.png' }, { rel: 'apple-touch-icon', href: '/apple-touch-icon.png' }],
    },
  },
})
