<template>
  <main :class="$style['admin-layout']">
    <div :class="$style['admin-layout__container']">
      <slot />
    </div>
  </main>
</template>

<style module>
  .admin-layout {
    inline-size: 100%;
    min-block-size: 100%;
    padding-block: clamp(var(--space-5), 4vw, var(--space-8));
    padding-inline: clamp(var(--space-4), 5vw, var(--space-8));
    background: var(--background);
  }

  .admin-layout__container {
    inline-size: 100%;
    max-inline-size: 64rem;
    margin-inline: auto;
    min-inline-size: 0;
  }
</style>
