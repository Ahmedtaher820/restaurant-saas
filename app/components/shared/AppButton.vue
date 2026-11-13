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
//#endregion

/***************************************
 **** Section General Imports  *********
 **************************************/
//#region General Imports
import type { AppButtonProps } from '~/interfaces/ui'
//#endregion

/***************************************
 **** Section Props Declaration  ******
 **************************************/
//#region Props
const props = withDefaults(defineProps<AppButtonProps>(), {
  label: '',
  variant: 'primary',
  size: 'md',
  block: false,
  disabled: false,
  type: 'button',
  to: undefined,
  href: undefined,
  external: false,
  ariaLabel: undefined
})
//#endregion

/***************************************
 **** Section Emits Declaration ********
 **************************************/
//#region Emits
const emit = defineEmits<{
  click: [event: MouseEvent]
}>()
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
const classes = computed(() => [
  'app-button',
  `app-button--${props.variant}`,
  `app-button--${props.size}`,
  {
    'app-button--block': props.block,
    'app-button--disabled': props.disabled
  }
])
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
const onClick = (event: MouseEvent) => {
  if (props.disabled) {
    event.preventDefault()
    return
  }

  emit('click', event)
}
//#endregion
</script>

<template>
  <NuxtLink
    v-if="to"
    :to="to"
    class="app-button-link"
    :class="classes"
    :aria-label="ariaLabel || label"
    @click="onClick"
  >
    <slot>{{ label }}</slot>
  </NuxtLink>

  <a
    v-else-if="href"
    :href="href"
    class="app-button-link"
    :class="classes"
    :target="external ? '_blank' : undefined"
    :rel="external ? 'noopener noreferrer' : undefined"
    :aria-label="ariaLabel || label"
    @click="onClick"
  >
    <slot>{{ label }}</slot>
  </a>

  <button
    v-else
    :type="type"
    class="app-button-link"
    :class="classes"
    :disabled="disabled"
    :aria-label="ariaLabel || label"
    @click="onClick"
  >
    <slot>{{ label }}</slot>
  </button>
</template>

<style scoped lang="scss">
.app-button {
  @apply inline-flex items-center justify-center gap-2 rounded-xl font-semibold transition duration-200;
  @apply focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold;

  &--sm {
    @apply px-3 py-2 text-sm;
  }

  &--md {
    @apply px-5 py-3 text-sm md:text-base;
  }

  &--lg {
    @apply px-6 py-3.5 text-base;
  }

  &--block {
    @apply w-full;
  }

  &--primary {
    @apply bg-gold text-navy hover:bg-gold-soft;
  }

  &--secondary {
    @apply border border-gold text-navy dark:text-ivory hover:bg-gold/10;
  }

  &--ghost {
    @apply bg-transparent text-navy dark:text-ivory hover:bg-navy/5 dark:hover:bg-white/5;
  }

  &--whatsapp {
    @apply bg-[#25D366] text-white hover:bg-[#1ebe57];
  }

  &--disabled {
    @apply cursor-not-allowed opacity-60;
  }
}
</style>
