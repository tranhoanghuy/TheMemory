/** Đèn bàn hay phòng tối. Script trong nuxt.config đã đặt sẵn trước khi vẽ. */
export function useLight() {
  const theme = useState<'light' | 'dark'>('light', () => 'light')
  onMounted(() => { theme.value = document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light' })
  return {
    theme,
    toggle() {
      theme.value = theme.value === 'dark' ? 'light' : 'dark'
      if (theme.value === 'dark') document.documentElement.dataset.theme = 'dark'
      else delete document.documentElement.dataset.theme
      sound('switch')
      try { localStorage.setItem('light', theme.value) } catch { /* chế độ riêng tư */ }
    },
  }
}
