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
    background: #c5a46d;
    color: #101c2c;

    &:hover {
      background: #d4b984;
      color: #101c2c;
    }
  }

  &--secondary {
    border: 1px solid #c5a46d;
    background: transparent;
    color: var(--color-text);

    &:hover {
      background: rgba(197, 164, 109, 0.12);
      color: var(--color-text);
    }
  }

  &--ghost {
    background: transparent;
    color: var(--color-text);

    &:hover {
      background: rgba(197, 164, 109, 0.12);
      color: var(--color-text);
    }
  }

  &--whatsapp {
    background: #25d366;
    color: #ffffff;

    &:hover {
      background: #1ebe57;
      color: #ffffff;
    }
  }

  &--disabled {
    @apply cursor-not-allowed opacity-60;
  }
}
</style>
