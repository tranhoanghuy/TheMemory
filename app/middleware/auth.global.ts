export default defineNuxtRouteMiddleware(async (to) => {
  if (to.path === '/demo') return
  const me = useMe().value ?? await loadMe()
  const inside = me.signedIn && me.slot !== undefined
  if (to.path === '/invite') return
  if (to.path === '/login') return inside ? navigateTo('/') : undefined
  if (!inside) return navigateTo('/login')
})
