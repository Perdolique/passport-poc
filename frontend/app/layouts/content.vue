<template>
  <div :class="$style['content-layout']">
    <div :class="$style['content-layout__container']">
      <slot />
    </div>
  </div>
</template>

<style module>
  .content-layout {
    inline-size: 100%;
    min-block-size: 100%;
    padding-block: clamp(var(--space-4), 2.5vw, var(--space-6));
    padding-inline: clamp(var(--space-4), 6vw, var(--space-8));
  }

  .content-layout__container {
    inline-size: min(100%, 64rem);
    margin-inline: auto;
    min-inline-size: 0;
  }
</style>
