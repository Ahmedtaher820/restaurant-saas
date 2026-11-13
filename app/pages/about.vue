<script setup lang="ts">
/***************************************
 **** Section Imports Icons ***********
 **************************************/
//#region Imports Icons
//#endregion

/***************************************
 **** Section Imports Components ******
 **************************************/
//#region Imports Components
import PwaInstallButton from '~/components/shared/PwaInstallButton.vue'
import WhatsAppButton from '~/components/shared/WhatsAppButton.vue'
//#endregion

/***************************************
 **** Section Imports Functions *******
 **************************************/
//#region Imports Functions
//#endregion

/***************************************
 **** Section Meta Declaration  ******
 **************************************/
//#region meta
const { t } = useI18n()

definePageMeta({
  pageName: 'About Page',
  title: 'About Page'
})

useSeoPage(
  computed(() => ({
    title: t('about.seoTitle'),
    description: t('about.seoDescription'),
    keywords: t('about.seoKeywords')
  }))
)
//#endregion

/***************************************
 **** Section Emits Declaration ********
 **************************************/
//#region Emits
//#endregion

/***************************************
 **** Section Variables Declaration ****
 **************************************/
//#region Variables
//#endregion

/***************************************
 **** Section Meta Declaration  ******
 **************************************/
//#region Meta
//#endregion

/***************************************
 **** Section Computed Variables  ******
 **************************************/
//#region Computed
//#endregion

/***************************************
 **** Section Watchers *****************
 **************************************/
//#region Watchers
//#endregion

/***************************************
 **** Section Lifecycle Hooks  *********
 **************************************/
//#region Lifecycle Hooks
//#endregion

/***************************************
 **** Section Functions Declaration ****
 **************************************/
//#region Functions
//#endregion
</script>

<template>
  <div class="about-page">
    <h1>{{ t('about.title') }}</h1>
    <p>{{ t('about.text') }}</p>

    <div class="about-page__actions">
      <WhatsAppButton />
      <PwaInstallButton />
    </div>
  </div>
</template>

<style scoped lang="scss">
.about-page {
  @apply min-h-[50vh] rounded-3xl border border-[var(--color-border)] bg-[var(--color-surface)] p-6 shadow-soft md:p-10;

  h1 {
    @apply mb-4 text-3xl font-bold text-[var(--color-text)];
  }

  p {
    @apply mb-6 max-w-3xl text-sm leading-8 text-[var(--color-text-muted)] md:text-base;
  }

  &__actions {
    @apply flex flex-wrap gap-3;
  }
}
</style>
