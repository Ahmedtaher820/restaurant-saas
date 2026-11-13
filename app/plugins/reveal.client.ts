export default defineNuxtPlugin((nuxtApp) => {
  const { bindReveal } = useRevealOnScroll()

  const run = () => {
    nextTick(() => bindReveal(document))
  }

  nuxtApp.hook('page:finish', run)
  onNuxtReady(run)
})
