export default defineNuxtPlugin((nuxtApp) => {
  const { bindReveal } = useRevealOnScroll()

  const run = () => {
    nextTick(() => bindReveal(document))
  }

  nuxtApp.hook('page:finish', run)
  nuxtApp.hook('app:mounted', run)
  onNuxtReady(run)

  // Catch cards that mount later (lazy sections / client-only).
  if (import.meta.client) {
    const mutationObserver = new MutationObserver(() => run())
    onNuxtReady(() => {
      mutationObserver.observe(document.body, {
        childList: true,
        subtree: true
      })
    })
  }
})
