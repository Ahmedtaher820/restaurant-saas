<script setup lang="ts">
/***************************************
 **** Section Imports Icons ************
 **************************************/
//#region Imports Icons
//#endregion

/***************************************
 **** Section Imports Components *******
 **************************************/
//#region Imports Components
import AppButton from '~/components/shared/AppButton.vue'
//#endregion

/***************************************
 **** Section General Imports  *********
 **************************************/
//#region General Imports
//#endregion

/***************************************
 **** Section Props Declaration  ******
 **************************************/
//#region Props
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
const { t } = useI18n()
const { showIosGuide, closeIosGuide, promptInstall, canInstall, isIos } =
  usePwaInstall()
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
const retryInstall = async () => {
  closeIosGuide()
  await promptInstall()
}
//#endregion
</script>

<template>
  <div
    v-if="showIosGuide"
    class="pwa-install-guide"
    role="dialog"
    aria-modal="true"
    :aria-label="t('pwa.iosTitle')"
  >
    <div class="pwa-install-guide__card">
      <h3>{{ t('pwa.iosTitle') }}</h3>
      <p>{{ t('pwa.androidHint') }}</p>
      <ol>
        <li>{{ t('pwa.iosStep1') }}</li>
        <li>{{ t('pwa.iosStep2') }}</li>
        <li>{{ t('pwa.iosStep3') }}</li>
      </ol>

      <div class="pwa-install-guide__actions">
        <AppButton
          v-if="canInstall && !isIos"
          :label="t('actions.installApp')"
          variant="primary"
          @click="retryInstall"
        />
        <AppButton
          label="OK"
          variant="secondary"
          @click="closeIosGuide"
        />
      </div>
    </div>
  </div>
</template>

<style scoped lang="scss">
.pwa-install-guide {
  @apply fixed inset-0 z-[80] flex items-center justify-center bg-navy/55 p-4;

  &__card {
    @apply w-full max-w-md rounded-3xl bg-[var(--color-surface)] p-5 text-[var(--color-text)] shadow-soft;

    h3 {
      @apply mb-2 text-xl font-bold;
    }

    p {
      @apply mb-3 text-sm leading-7 text-[var(--color-text-muted)];
    }

    ol {
      @apply mb-5 list-decimal pe-5 text-sm leading-7 text-[var(--color-text-muted)];
    }
  }

  &__actions {
    @apply flex flex-wrap gap-2;
  }
}
</style>
