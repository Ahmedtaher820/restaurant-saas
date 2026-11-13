import type { PwaInstallState } from '~/interfaces/pwa'

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>
}

export const usePwaInstall = () => {
  const state = useState<PwaInstallState>('pwa-install-state', () => 'idle')
  const deferredPrompt = useState<BeforeInstallPromptEvent | null>(
    'pwa-deferred-prompt',
    () => null
  )
  const showIosGuide = useState('pwa-ios-guide', () => false)

  const isStandalone = computed(() => {
    if (!import.meta.client) {
      return false
    }

    const media = window.matchMedia('(display-mode: standalone)').matches
    const iosStandalone = 'standalone' in navigator && Boolean((navigator as Navigator & { standalone?: boolean }).standalone)
    return media || iosStandalone
  })

  const isIos = computed(() => {
    if (!import.meta.client) {
      return false
    }

    return /iphone|ipad|ipod/i.test(navigator.userAgent)
  })

  const canInstall = computed(() => state.value === 'available' || state.value === 'ios-manual')

  const detectState = () => {
    if (!import.meta.client) {
      return
    }

    if (isStandalone.value) {
      state.value = 'installed'
      return
    }

    if (isIos.value) {
      state.value = 'ios-manual'
      return
    }

    if (deferredPrompt.value) {
      state.value = 'available'
      return
    }

    state.value = 'unsupported'
  }

  const registerInstallPromptListener = () => {
    if (!import.meta.client) {
      return
    }

    window.addEventListener('beforeinstallprompt', (event: Event) => {
      event.preventDefault()
      deferredPrompt.value = event as BeforeInstallPromptEvent
      state.value = 'available'
    })

    window.addEventListener('appinstalled', () => {
      deferredPrompt.value = null
      state.value = 'installed'
      showIosGuide.value = false
    })

    detectState()
  }

  const promptInstall = async () => {
    if (!import.meta.client) {
      return
    }

    detectState()

    if (state.value === 'installed') {
      return
    }

    if (state.value === 'ios-manual' || isIos.value) {
      state.value = 'ios-manual'
      showIosGuide.value = true
      return
    }

    if (deferredPrompt.value) {
      await deferredPrompt.value.prompt()
      const choice = await deferredPrompt.value.userChoice
      deferredPrompt.value = null

      if (choice.outcome === 'accepted') {
        state.value = 'installed'
      } else {
        detectState()
      }
      return
    }

    // Chromium may not fire beforeinstallprompt until criteria are met.
    // Still show actionable guidance instead of a dead button.
    state.value = 'unsupported'
    showIosGuide.value = true
  }

  const closeIosGuide = () => {
    showIosGuide.value = false
  }

  return {
    state,
    canInstall,
    isStandalone,
    isIos,
    showIosGuide,
    promptInstall,
    closeIosGuide,
    registerInstallPromptListener,
    detectState
  }
}
