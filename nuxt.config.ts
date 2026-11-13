// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  compatibilityDate: '2025-07-15',
  devtools: { enabled: false },

  ssr: true,

  modules: [
    '@pinia/nuxt',
    '@vueuse/nuxt/module',
    '@nuxtjs/i18n',
    '@nuxtjs/tailwindcss',
    '@nuxt/image',
    '@vite-pwa/nuxt'
  ],

  css: ['~/assets/css/main.css'],

  image: {
    quality: 88,
    format: ['webp'],
    screens: {
      xs: 320,
      sm: 640,
      md: 768,
      lg: 1024,
      xl: 1280,
      xxl: 1536,
      '2xl': 1920
    },
    densities: [1, 2]
  },

  app: {
    head: {
      htmlAttrs: {
        lang: 'ar',
        dir: 'rtl'
      },
      charset: 'utf-8',
      viewport: 'width=device-width, initial-scale=1, viewport-fit=cover',
      link: [
        { rel: 'icon', type: 'image/png', href: '/icons/icon-192.png' },
        { rel: 'apple-touch-icon', href: '/icons/apple-touch-icon.png' },
        { rel: 'manifest', href: '/manifest.webmanifest' },
        {
          rel: 'preload',
          as: 'font',
          type: 'font/woff2',
          href: '/fonts/cairo-arabic-400-normal.woff2',
          crossorigin: 'anonymous'
        },
        {
          rel: 'preload',
          as: 'font',
          type: 'font/woff2',
          href: '/fonts/cairo-arabic-700-normal.woff2',
          crossorigin: 'anonymous'
        },
        {
          rel: 'preload',
          as: 'font',
          type: 'font/woff2',
          href: '/fonts/cairo-arabic-600-normal.woff2',
          crossorigin: 'anonymous'
        }
      ],
      meta: [
        { name: 'theme-color', content: '#101C2C' },
        { name: 'format-detection', content: 'telephone=no' }
      ]
    }
  },

  runtimeConfig: {
    public: {
      siteUrl: process.env.NUXT_PUBLIC_SITE_URL || 'https://mashawirk.ae',
      whatsappPhone: process.env.NUXT_PUBLIC_WHATSAPP_PHONE || '971500000000',
      contactPhoneDisplay: process.env.NUXT_PUBLIC_CONTACT_PHONE_DISPLAY || '+971 50 000 0000',
      companyAddressAr: 'القصيص، دبي',
      companyAddressEn: 'Al Qusais, Dubai'
    }
  },

  i18n: {
    locales: [
      {
        code: 'ar',
        language: 'ar-AE',
        name: 'العربية',
        dir: 'rtl',
        file: 'ar.json'
      },
      {
        code: 'en',
        language: 'en-AE',
        name: 'English',
        dir: 'ltr',
        file: 'en.json'
      }
    ],
    defaultLocale: 'ar',
    strategy: 'prefix_except_default',
    lazy: true,
    langDir: 'locales',
    restructureDir: 'i18n',
    detectBrowserLanguage: {
      cookieKey: 'mashawirk_locale',
      fallbackLocale: 'ar',
      useCookie: true,
      redirectOn: 'root'
    },
    baseUrl: process.env.NUXT_PUBLIC_SITE_URL || 'https://mashawirk.ae'
  },

  pinia: {
    storesDirs: ['./stores/**']
  },

  vite: {
    css: {
      preprocessorOptions: {
        scss: {
          api: 'modern-compiler'
        }
      }
    }
  },

  pwa: {
    registerType: 'autoUpdate',
    injectRegister: 'auto',
    strategies: 'generateSW',
    includeAssets: [
      'favicon.ico',
      'icons/icon-192.png',
      'icons/icon-512.png',
      'icons/apple-touch-icon.png'
    ],
    manifest: {
      id: '/',
      name: 'Mashawirk | مشاويرك',
      short_name: 'مشاويرك',
      description:
        'توصيل طرود وطلبات ومستلزمات داخل الإمارات مع توصيل دولي إلى السعودية وعمان وقطر',
      theme_color: '#101C2C',
      background_color: '#F5F3EF',
      display: 'standalone',
      orientation: 'portrait-primary',
      lang: 'ar',
      dir: 'rtl',
      start_url: '/',
      scope: '/',
      icons: [
        {
          src: '/icons/icon-192.png',
          sizes: '192x192',
          type: 'image/png',
          purpose: 'any'
        },
        {
          src: '/icons/icon-512.png',
          sizes: '512x512',
          type: 'image/png',
          purpose: 'any'
        },
        {
          src: '/icons/icon-512.png',
          sizes: '512x512',
          type: 'image/png',
          purpose: 'maskable'
        }
      ]
    },
    workbox: {
      navigateFallback: '/',
      globPatterns: [
        '**/*.{js,css,html,png,svg,ico,webp,woff2,webmanifest}'
      ]
    },
    client: {
      installPrompt: true
    },
    devOptions: {
      enabled: false,
      suppressWarnings: true,
      type: 'module',
      navigateFallback: '/'
    }
  },

  nitro: {
    compressPublicAssets: true,
    minify: true,
    prerender: {
      crawlLinks: false
    }
  },

  experimental: {
    payloadExtraction: true,
    componentIslands: true
  }
})
