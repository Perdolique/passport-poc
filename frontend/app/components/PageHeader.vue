<script setup lang="ts">
interface Props {
  title: string
  description?: string
}

defineProps<Props>()
</script>

<template>
  <header :class="$style.pageHeader">
    <h1 :class="$style.pageTitle">{{ title }}</h1>
    <p v-if="description || $slots.description" :class="$style.pageDescription">
      <slot name="description">{{ description }}</slot>
    </p>
  </header>
</template>

<style module>
  .pageHeader {
    margin-block-end: var(--space-6);
  }

  .pageTitle {
    font-size: 1.75rem;
    font-weight: 700;
    margin-block-end: var(--space-2);
  }

  .pageDescription {
    color: var(--text-muted);
    font-size: 0.9375rem;
    max-inline-size: 58ch;
  }
</style>
