<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRoute } from '#app'
import { useAuth } from '~/composables/use-auth'
import { getSafeRedirectTarget, navigateToRedirectTarget } from '~/utils/redirect'

const { isLoggedIn, isLoading, fetchSession, loginWithTwitch, loginAnonymous } = useAuth()
const route = useRoute()
const isSessionCheckComplete = ref(false)

const redirectTarget = computed(() =>
  getSafeRedirectTarget(route.query as Record<string, unknown>),
)

onMounted(async () => {
  if (!isLoggedIn.value && !isLoading.value) {
    await fetchSession()
  }

  if (isLoggedIn.value) {
    await navigateToRedirectTarget(redirectTarget.value)
    return
  }

  isSessionCheckComplete.value = true
})

async function handleAnonymous() {
  await loginAnonymous()
  await navigateToRedirectTarget(redirectTarget.value)
}

function handleTwitch() {
  loginWithTwitch(redirectTarget.value)
}
</script>

<template>
  <main :class="$style.login">
    <div v-if="!isSessionCheckComplete" :class="$style['login__loader']">
      <div :class="$style['login__spinner']" aria-hidden="true"></div>
      <p>Checking session...</p>
    </div>

    <div v-else :class="$style['login__card']">
      <h1 :class="$style['login__title']">Sign in</h1>
      <p :class="$style['login__subtitle']">Choose how you want to continue</p>

      <div :class="$style['login__buttons']">
        <button
          :class="[
            'btn',
            $style['login__button'],
            $style['login__button--twitch'],
          ]"
          aria-label="Continue with Twitch"
          :disabled="isLoading"
          @click="handleTwitch"
        >
          <svg class="btn__icon" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d="M11.571 4.714h1.715v5.143H11.57zm4.715 0H18v5.143h-1.714zM6 0L1.714 4.286v15.428h5.143V24l4.286-4.286h3.428L22.286 12V0zm14.571 11.143l-3.428 3.428h-3.429l-3 3v-3H6.857V1.714h13.714Z"/>
          </svg>
        </button>

        <div :class="$style['login__divider']">
          <span>or</span>
        </div>

        <button
          :class="[
            'btn',
            $style['login__button'],
            $style['login__button--guest'],
          ]"
          :disabled="isLoading"
          @click="handleAnonymous"
        >
          Continue as Guest
        </button>
      </div>

      <NuxtLink to="/" :class="$style['login__back']">← Back to home</NuxtLink>
    </div>
  </main>
</template>

<style module>
  .login {
    display: grid;
    place-items: center;
    min-block-size: 100%;
    padding: var(--space-4);
  }

  .login__card {
    inline-size: 100%;
    max-inline-size: 24rem;
    padding: var(--space-6);
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: var(--radius-lg);
  }

  .login__loader {
    display: grid;
    justify-items: center;
    gap: var(--space-3);
    color: var(--text-muted);
  }

  .login__spinner {
    inline-size: 2rem;
    block-size: 2rem;
    border: 3px solid var(--border);
    border-block-start-color: var(--primary);
    border-radius: 50%;
    animation: spin 0.8s linear infinite;
  }

  .login__title {
    font-size: 1.5rem;
    font-weight: 700;
    margin-block-end: var(--space-1);
  }

  .login__subtitle {
    color: var(--text-muted);
    margin-block-end: var(--space-6);
  }

  .login__buttons {
    display: grid;
    gap: var(--space-3);
  }

  .login__button {
    inline-size: min(100%, 18rem);
    justify-self: center;
    block-size: 2.875rem;
    justify-content: center;
    padding-inline: var(--space-4);
    font-weight: 600;
    border: 1px solid transparent;
  }

  .login__button--twitch {
    inline-size: 2.875rem;
    padding-inline: 0;
    background: #9146ff;
    color: white;

    & :global(.btn__icon) {
      inline-size: 0.9rem;
      block-size: 0.9rem;
    }

    &:hover:not(:disabled) {
      background: #7c3aed;
    }
  }

  .login__button--guest {
    background: var(--surface);
    color: var(--text);
    border-color: var(--border);

    &:hover:not(:disabled) {
      background: var(--background);
    }
  }

  .login__divider {
    display: flex;
    align-items: center;
    inline-size: min(100%, 18rem);
    justify-self: center;
    gap: var(--space-3);
    color: var(--text-muted);
    font-size: 0.875rem;

    &::before,
    &::after {
      content: '';
      flex: 1;
      block-size: 1px;
      background: var(--border);
    }
  }

  .login__back {
    display: block;
    margin-block-start: var(--space-4);
    text-align: center;
    color: var(--text-muted);
    text-decoration: none;

    &:hover {
      color: var(--text);
    }
  }

  @keyframes spin {
    to {
      transform: rotate(360deg);
    }
  }
</style>
