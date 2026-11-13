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
import HomeBookingForm from '~/components/home/HomeBookingForm.vue'
import HomeCoverageSection from '~/components/home/HomeCoverageSection.vue'
import HomeFeaturesSection from '~/components/home/HomeFeaturesSection.vue'
import HomeHeroSection from '~/components/home/HomeHeroSection.vue'
import HomeServicesSection from '~/components/home/HomeServicesSection.vue'
import HomeStepsSection from '~/components/home/HomeStepsSection.vue'
import HomeWhatsappBand from '~/components/home/HomeWhatsappBand.vue'
import HomeWhySection from '~/components/home/HomeWhySection.vue'
import InquiryStrip from '~/components/shared/InquiryStrip.vue'
import LoadLazyHydrate from '~/components/shared/LoadLazyHydrate.vue'
import PwaInstallSection from '~/components/shared/PwaInstallSection.vue'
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
  pageName: 'Home Page',
  title: 'Home Page'
})

useSeoPage(
  computed(() => ({
    title: t('home.seoTitle'),
    description: t('home.seoDescription'),
    keywords: t('home.seoKeywords')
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
  <div class="home-page">
    <HomeHeroSection />

    <div class="home-page__stack">
      <HomeWhySection />
      <HomeFeaturesSection />
      <HomeStepsSection />
      <HomeServicesSection />

      <LoadLazyHydrate :client-only="true" margin="250px">
        <PwaInstallSection />
      </LoadLazyHydrate>

      <LoadLazyHydrate :client-only="true" margin="250px">
        <HomeCoverageSection />
      </LoadLazyHydrate>

      <InquiryStrip />
      <HomeWhatsappBand />

      <LoadLazyHydrate :client-only="true" margin="200px">
        <HomeBookingForm />
      </LoadLazyHydrate>
    </div>
  </div>
</template>

<style scoped lang="scss">
.home-page {
  @apply min-h-screen;

  &__stack {
    @apply mt-8 flex flex-col gap-8 md:gap-10;
  }
}
</style>
