import type { PwaInstallState } from '~/interfaces/pwa'

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>
}

type PwaApi = {
  showInstallPrompt?: boolean
  needRefresh?: boolean
  offlineReady?: boolean
  isPWAInstalled?: boolean
  install?: () => Promise<void> | void
  cancelInstall?: () => void
}

export const usePwaInstall = () => {
  const state = useState<PwaInstallState>('pwa-install-state', () => 'idle')
  const deferredPrompt = useState<BeforeInstallPromptEvent | null>(
    'pwa-deferred-prompt',
    () => null
  )
  const showIosGuide = useState('pwa-ios-guide', () => false)
  const isInstalling = useState('pwa-installing', () => false)

  const pwa = computed<PwaApi | null>(() => {
    if (!import.meta.client) {
      return null
    }

    return (useNuxtApp().$pwa as PwaApi | undefined) || null
  })

  const isStandalone = computed(() => {
    if (!import.meta.client) {
      return false
    }

    const media = window.matchMedia('(display-mode: standalone)').matches
    const iosStandalone =
      'standalone' in navigator &&
      Boolean((navigator as Navigator & { standalone?: boolean }).standalone)

    return media || iosStandalone || Boolean(pwa.value?.isPWAInstalled)
  })

  const isIos = computed(() => {
    if (!import.meta.client) {
      return false
    }

    return /iphone|ipad|ipod/i.test(navigator.userAgent)
  })

  const canInstall = computed(
    () =>
      Boolean(pwa.value?.showInstallPrompt) ||
      state.value === 'available' ||
      state.value === 'ios-manual'
  )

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

    if (pwa.value?.showInstallPrompt || deferredPrompt.value) {
      state.value = 'available'
      return
    }

    state.value = 'unsupported'
  }

  const registerInstallPromptListener = () => {
    if (!import.meta.client) {
      return
    }

    // Fallback capture if vite-pwa prompt is delayed/unavailable.
    window.addEventListener('beforeinstallprompt', (event: Event) => {
      event.preventDefault()
      deferredPrompt.value = event as BeforeInstallPromptEvent
      state.value = 'available'
      showIosGuide.value = false
    })

    window.addEventListener('appinstalled', () => {
      deferredPrompt.value = null
      state.value = 'installed'
      showIosGuide.value = false
      isInstalling.value = false
    })

    detectState()
  }

  const promptInstall = async () => {
    if (!import.meta.client || isInstalling.value) {
      return
    }

    detectState()

    if (state.value === 'installed' || isStandalone.value) {
      state.value = 'installed'
      return
    }

    // iOS never supports programmatic install prompt.
    if (isIos.value) {
      state.value = 'ios-manual'
      showIosGuide.value = true
      return
    }

    isInstalling.value = true

    try {
      // 1) Official Nuxt PWA helper (preferred)
      if (pwa.value?.install && pwa.value.showInstallPrompt) {
        await pwa.value.install()
        detectState()
        if (isStandalone.value) {
          state.value = 'installed'
          showIosGuide.value = false
          return
        }
      }

      // 2) Native deferred beforeinstallprompt
      if (deferredPrompt.value) {
        await deferredPrompt.value.prompt()
        const choice = await deferredPrompt.value.userChoice
        deferredPrompt.value = null

        if (choice.outcome === 'accepted') {
          state.value = 'installed'
          showIosGuide.value = false
          return
        }

        detectState()
        return
      }

      // 3) Last attempt: call install anyway if API exists
      if (pwa.value?.install) {
        await pwa.value.install()
        detectState()
        if (pwa.value.showInstallPrompt === false && !isStandalone.value) {
          showIosGuide.value = true
        }
        return
      }

      showIosGuide.value = true
      state.value = 'unsupported'
    } finally {
      isInstalling.value = false
    }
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
    isInstalling,
    promptInstall,
    closeIosGuide,
    registerInstallPromptListener,
    detectState
  }
}
