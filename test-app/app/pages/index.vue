<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { useRoute } from '#app'
import { $fetch } from 'ofetch'

interface WhoAmI {
  sub: string;
  nickname: string;
  isAnonymous: boolean;
  createdAt: string;
}

interface StatusCodeCarrier {
  statusCode?: number;
  status?: number;
}

const isLoading = ref(true)
const user = ref<WhoAmI | null>(null)
const errorMessage = ref('')
const route = useRoute()

function getStatusCode(error: unknown): number | null {
  if (typeof error !== 'object' || error === null) {
    return null
  }

  const candidate = error as StatusCodeCarrier

  if (typeof candidate.statusCode === 'number') {
    return candidate.statusCode
  }

  if (typeof candidate.status === 'number') {
    return candidate.status
  }

  return null
}

async function fetchWhoAmI(): Promise<void> {
  isLoading.value = true
  errorMessage.value = ''

  try {
    user.value = await $fetch<WhoAmI>('/api/auth/me', {
      credentials: 'include',
    })
  } catch (error) {
    user.value = null

    if (getStatusCode(error) !== 401) {
      errorMessage.value = 'Could not load profile information'
    }
  } finally {
    isLoading.value = false
  }
}

function signInWithPassport(): void {
  if (import.meta.client) {
    const returnTo = route.fullPath.startsWith('/')
      ? route.fullPath
      : '/'
    const returnToWithoutHash = returnTo.split('#')[0] || '/'

    const loginUrl = new globalThis.URL('/api/auth/login', globalThis.location.origin)
    loginUrl.searchParams.set('return_to', returnToWithoutHash)

    globalThis.location.href = loginUrl.toString()
  }
}

async function logout(): Promise<void> {
  isLoading.value = true
  errorMessage.value = ''

  try {
    await $fetch('/api/auth/logout', {
      method: 'POST',
      credentials: 'include',
    })
    user.value = null
  } catch {
    errorMessage.value = 'Logout failed'
  } finally {
    isLoading.value = false
  }
}

onMounted(() => {
  void fetchWhoAmI()
})
</script>

<template>
  <main class="page">
    <section class="card">
      <h1 class="title">Test App</h1>
      <p class="subtitle">
        This local app signs in through Passport and reads user info via OAuth.
      </p>

      <div v-if="isLoading && user === null" class="checking-state">
        Checking active session...
      </div>

      <div v-else-if="user === null" class="actions">
        <button class="button button--primary" :disabled="isLoading" @click="signInWithPassport">
          SIGN IN WITH PASSPORT
        </button>
      </div>

      <div v-else>
        <article class="whoami">
          <h2 class="whoami__title">Who am I</h2>

          <div class="whoami__row">
            <span class="whoami__key">sub</span>
            <span class="whoami__value">{{ user.sub }}</span>
          </div>

          <div class="whoami__row">
            <span class="whoami__key">nickname</span>
            <span class="whoami__value">{{ user.nickname }}</span>
          </div>

          <div class="whoami__row">
            <span class="whoami__key">is_anonymous</span>
            <span class="whoami__value">{{ user.isAnonymous ? 'true' : 'false' }}</span>
          </div>

          <div class="whoami__row">
            <span class="whoami__key">created_at</span>
            <span class="whoami__value">{{ user.createdAt }}</span>
          </div>
        </article>

        <div class="actions">
          <button class="button button--secondary" :disabled="isLoading" @click="logout">
            Logout
          </button>
        </div>
      </div>

      <p v-if="errorMessage !== ''" class="error">{{ errorMessage }}</p>
    </section>
  </main>
</template>
