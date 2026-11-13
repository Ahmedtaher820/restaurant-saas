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
import WhatsAppButton from '~/components/shared/WhatsAppButton.vue'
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
const { openWhatsapp } = useWhatsapp()

const serviceType = ref('orders')
const pickup = ref('')
const destination = ref('')
const date = ref('')
const time = ref('')
const notes = ref('')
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
const serviceOptions = computed(() => [
  { value: 'orders', label: t('form.orders'), messageKey: 'services.ordersMsg' },
  { value: 'supplies', label: t('form.supplies'), messageKey: 'services.suppliesMsg' },
  { value: 'international', label: t('form.international'), messageKey: 'services.internationalMsg' },
  { value: 'passenger', label: t('form.passenger'), messageKey: 'services.passengerMsg' }
])

const composedMessage = computed(() => {
  const selected = serviceOptions.value.find((item) => item.value === serviceType.value)
  const lines = [
    t(selected?.messageKey || 'services.ordersMsg'),
    `${t('form.serviceType')}: ${selected?.label || ''}`,
    `${t('form.pickup')}: ${pickup.value || '-'}`,
    `${t('form.destination')}: ${destination.value || '-'}`,
    `${t('form.date')}: ${date.value || '-'}`,
    `${t('form.time')}: ${time.value || '-'}`,
    `${t('form.notes')}: ${notes.value || '-'}`
  ]

  return lines.join('\n')
})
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
const submitToWhatsapp = () => {
  openWhatsapp({
    message: composedMessage.value
  })
}
//#endregion
</script>

<template>
  <section class="home-booking-form" aria-labelledby="booking-form-title">
    <div class="home-booking-form__intro">
      <h2 id="booking-form-title">
        {{ t('home.formTitle') }}
      </h2>
      <p>{{ t('home.formText') }}</p>
      <WhatsAppButton />
    </div>

    <form class="home-booking-form__form" @submit.prevent="submitToWhatsapp">
      <label>
        <span>{{ t('form.serviceType') }}</span>
        <select v-model="serviceType">
          <option
            v-for="option in serviceOptions"
            :key="option.value"
            :value="option.value"
          >
            {{ option.label }}
          </option>
        </select>
      </label>

      <label>
        <span>{{ t('form.pickup') }}</span>
        <input v-model="pickup" type="text" autocomplete="street-address">
      </label>

      <label>
        <span>{{ t('form.destination') }}</span>
        <input v-model="destination" type="text" autocomplete="street-address">
      </label>

      <div class="home-booking-form__row">
        <label>
          <span>{{ t('form.date') }}</span>
          <input v-model="date" type="date">
        </label>
        <label>
          <span>{{ t('form.time') }}</span>
          <input v-model="time" type="time">
        </label>
      </div>

      <label>
        <span>{{ t('form.notes') }}</span>
        <textarea v-model="notes" rows="3" />
      </label>

      <AppButton
        type="submit"
        variant="whatsapp"
        block
        :label="t('form.submitWhatsapp')"
      />
    </form>
  </section>
</template>

<style scoped lang="scss">
.home-booking-form {
  @apply grid gap-6 rounded-3xl border border-[var(--color-border)] bg-[var(--color-surface)] p-6 shadow-soft md:grid-cols-2 md:p-8;

  &__intro {
    h2 {
      @apply mb-3 text-2xl font-bold text-[var(--color-text)];
    }

    p {
      @apply mb-5 text-sm leading-7 text-[var(--color-text-muted)];
    }
  }

  &__form {
    @apply space-y-4;
  }

  label {
    @apply flex flex-col gap-2 text-sm font-semibold text-[var(--color-text)];
  }

  input,
  select,
  textarea {
    @apply rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] px-3 py-2.5 text-sm font-normal text-[var(--color-text)];
  }

  &__row {
    @apply grid gap-4 sm:grid-cols-2;
  }
}
</style>
