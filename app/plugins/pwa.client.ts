export default defineNuxtPlugin(() => {
  const { registerInstallPromptListener } = usePwaInstall()
  registerInstallPromptListener()
})
