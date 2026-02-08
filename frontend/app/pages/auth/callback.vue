<script setup lang="ts">
import { useRoute } from '#app'
import { computed, onMounted } from 'vue'
import { useAuth } from '~/composables/use-auth'
import { getSafeRedirectTarget, navigateToRedirectTarget } from '~/utils/redirect'

const { fetchSession } = useAuth()
const route = useRoute()

const redirectTarget = computed(() =>
  getSafeRedirectTarget(route.query as Record<string, unknown>),
)

onMounted(async () => {
  // Refresh session after OAuth callback
  await fetchSession()

  // Redirect to requested page (including /api/oauth/authorize) or dashboard.
  await navigateToRedirectTarget(redirectTarget.value)
})
</script>

<template>
  <main :class="$style.callback">
    <div :class="$style['callback__loader']">
      <div :class="$style['callback__spinner']" aria-hidden="true"></div>
      <p>Completing sign in...</p>
    </div>
  </main>
</template>

<style module>
  .callback {
    display: grid;
    place-items: center;
    min-block-size: 100%;
  }

  .callback__loader {
    text-align: center;
  }

  .callback__spinner {
    inline-size: 2rem;
    block-size: 2rem;
    margin-inline: auto;
    margin-block-end: var(--space-4);
    border: 3px solid var(--border);
    border-block-start-color: var(--primary);
    border-radius: 50%;
    animation: spin 0.8s linear infinite;
  }

  @keyframes spin {
    to {
      transform: rotate(360deg);
    }
  }
</style>
