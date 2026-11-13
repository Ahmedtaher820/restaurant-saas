import type { PwaDevicePlatform, PwaInstallState } from '~/interfaces/pwa'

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

const detectPlatform = (): PwaDevicePlatform => {
  if (!import.meta.client) {
    return 'other'
  }

  const ua = navigator.userAgent || ''
  const platform = navigator.platform || ''
  const maxTouch = navigator.maxTouchPoints || 0

  const isIpadOs =
    /ipad/i.test(ua) ||
    (platform === 'MacIntel' && maxTouch > 1)
  const isIphone = /iphone|ipod/i.test(ua)
  const isAndroid = /android/i.test(ua)
  const isMac = /macintosh|mac os x/i.test(ua) && !isIpadOs
  const isWindows = /windows|win32|win64/i.test(ua)

  if (isIphone || isIpadOs) {
    return 'ios'
  }

  if (isAndroid) {
    return 'android'
  }

  if (isMac) {
    return 'mac'
  }

  if (isWindows) {
    return 'windows'
  }

  return 'other'
}

export const usePwaInstall = () => {
  const state = useState<PwaInstallState>('pwa-install-state', () => 'idle')
  const deferredPrompt = useState<BeforeInstallPromptEvent | null>(
    'pwa-deferred-prompt',
    () => null
  )
  const showInstallGuide = useState('pwa-install-guide', () => false)
  const isInstalling = useState('pwa-installing', () => false)
  const devicePlatform = useState<PwaDevicePlatform>(
    'pwa-device-platform',
    () => 'other'
  )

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

  const isIos = computed(() => devicePlatform.value === 'ios')
  const isAndroid = computed(() => devicePlatform.value === 'android')
  const isDesktop = computed(
    () =>
      devicePlatform.value === 'mac' ||
      devicePlatform.value === 'windows' ||
      devicePlatform.value === 'other'
  )

  // Back-compat alias used by existing components.
  const showIosGuide = showInstallGuide

  const canInstall = computed(
    () =>
      Boolean(pwa.value?.showInstallPrompt) ||
      state.value === 'available' ||
      state.value === 'ios-manual' ||
      state.value === 'unsupported'
  )

  const refreshDevicePlatform = () => {
    if (!import.meta.client) {
      return
    }

    devicePlatform.value = detectPlatform()
  }

  const detectState = () => {
    if (!import.meta.client) {
      return
    }

    refreshDevicePlatform()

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

  const openInstallGuide = () => {
    refreshDevicePlatform()
    showInstallGuide.value = true
  }

  const registerInstallPromptListener = () => {
    if (!import.meta.client) {
      return
    }

    refreshDevicePlatform()

    window.addEventListener('beforeinstallprompt', (event: Event) => {
      event.preventDefault()
      deferredPrompt.value = event as BeforeInstallPromptEvent
      state.value = 'available'
      showInstallGuide.value = false
    })

    window.addEventListener('appinstalled', () => {
      deferredPrompt.value = null
      state.value = 'installed'
      showInstallGuide.value = false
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
      openInstallGuide()
      return
    }

    isInstalling.value = true

    try {
      if (pwa.value?.install && pwa.value.showInstallPrompt) {
        await pwa.value.install()
        detectState()
        if (isStandalone.value) {
          state.value = 'installed'
          showInstallGuide.value = false
          return
        }
      }

      if (deferredPrompt.value) {
        await deferredPrompt.value.prompt()
        const choice = await deferredPrompt.value.userChoice
        deferredPrompt.value = null

        if (choice.outcome === 'accepted') {
          state.value = 'installed'
          showInstallGuide.value = false
          return
        }

        detectState()
        openInstallGuide()
        return
      }

      if (pwa.value?.install) {
        await pwa.value.install()
        detectState()
        if (!isStandalone.value) {
          openInstallGuide()
        }
        return
      }

      openInstallGuide()
      state.value = 'unsupported'
    } finally {
      isInstalling.value = false
    }
  }

  const closeIosGuide = () => {
    showInstallGuide.value = false
  }

  const closeInstallGuide = closeIosGuide

  return {
    state,
    canInstall,
    isStandalone,
    isIos,
    isAndroid,
    isDesktop,
    devicePlatform,
    showIosGuide,
    showInstallGuide,
    isInstalling,
    promptInstall,
    openInstallGuide,
    closeIosGuide,
    closeInstallGuide,
    registerInstallPromptListener,
    detectState,
    refreshDevicePlatform
  }
}
