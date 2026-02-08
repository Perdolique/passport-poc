<script setup lang="ts">
import { definePageMeta, navigateTo, useRoute } from '#imports'
import { $fetch, FetchError } from 'ofetch'
import { computed, onMounted, ref } from 'vue'

definePageMeta({
  middleware: 'admin',
  layout: 'admin',
})

interface LinkedProvider {
  id: string;
  name: string;
  type: string;
  linkedAt: string;
}

interface AdminUserDetails {
  id: string;
  nickname: string;
  role: 'user' | 'admin';
  createdAt: string;
  providers: LinkedProvider[];
}

const route = useRoute()
const user = ref<AdminUserDetails | null>(null)
const loading = ref(true)
const errorMessage = ref<string | null>(null)
const actionErrorMessage = ref<string | null>(null)
const deletingUser = ref(false)

const userId = computed(() => {
  const value = route.params.userId
  return typeof value === 'string' ? value : ''
})

function formatDate(isoDate: string): string {
  return new Date(isoDate).toLocaleString()
}

async function fetchUser(): Promise<void> {
  loading.value = true
  errorMessage.value = null
  actionErrorMessage.value = null

  if (userId.value === '') {
    loading.value = false
    errorMessage.value = 'Invalid user ID'
    return
  }

  try {
    const data = await $fetch<{ user: AdminUserDetails }>(
      `/api/admin/users/${encodeURIComponent(userId.value)}`,
      {
        credentials: 'include',
      },
    )

    user.value = data.user
  } catch (error) {
    if (error instanceof FetchError) {
      errorMessage.value = error.data?.error || 'Failed to load user'
    } else {
      errorMessage.value = 'Failed to load user'
    }
  } finally {
    loading.value = false
  }
}

async function deleteUser(): Promise<void> {
  if (user.value === null) {
    return
  }

  actionErrorMessage.value = null

  if (user.value.role === 'admin') {
    actionErrorMessage.value = 'Admin users cannot be deleted'
    return
  }

  const confirmFn = globalThis.confirm
  const shouldDelete = confirmFn?.(
    `Delete user "${user.value.nickname}" (${user.value.id})? This action cannot be undone and will revoke active sessions.`,
  ) ?? false

  if (!shouldDelete) {
    return
  }

  deletingUser.value = true

  try {
    const data = await $fetch<{ success: boolean; userId: string }>(
      `/api/admin/users/${encodeURIComponent(user.value.id)}`,
      {
        method: 'DELETE',
        credentials: 'include',
      },
    )

    await navigateTo({
      path: '/admin/users',
      query: {
        deletedUserId: data.userId,
      },
    })
  } catch (error) {
    if (error instanceof FetchError) {
      actionErrorMessage.value = error.data?.error || 'Failed to delete user'
    } else {
      actionErrorMessage.value = 'Failed to delete user'
    }
  } finally {
    deletingUser.value = false
  }
}

onMounted(() => {
  void fetchUser()
})
</script>

<template>
  <div :class="$style.userPage">
    <PageHeader
      :title="user ? `User: ${user.nickname}` : 'User details'"
      description="Inspect a specific Passport user and remove non-admin accounts when needed."
    />

    <div v-if="loading" :class="[$style.message, $style['message--muted']]">
      Loading user...
    </div>

    <div v-else-if="errorMessage" :class="[$style.message, $style['message--error']]">
      {{ errorMessage }}
    </div>

    <template v-else-if="user">
      <section :class="$style.card">
        <h2>Profile</h2>
        <dl :class="$style.metaGrid">
          <div :class="$style.metaRow">
            <dt>Nickname</dt>
            <dd>{{ user.nickname }}</dd>
          </div>
          <div :class="$style.metaRow">
            <dt>User ID</dt>
            <dd :class="$style.mono">{{ user.id }}</dd>
          </div>
          <div :class="$style.metaRow">
            <dt>Role</dt>
            <dd>{{ user.role }}</dd>
          </div>
          <div :class="$style.metaRow">
            <dt>Created</dt>
            <dd>
              <time :datetime="user.createdAt">{{ formatDate(user.createdAt) }}</time>
            </dd>
          </div>
        </dl>
      </section>

      <section :class="$style.card">
        <h2>Linked providers</h2>
        <p v-if="user.providers.length === 0" :class="$style.empty">
          No OAuth providers linked.
        </p>

        <div v-else :class="$style.providers">
          <article
            v-for="provider in user.providers"
            :key="`${provider.id}-${provider.linkedAt}`"
            :class="$style.providerCard"
          >
            <p :class="$style.providerName">{{ provider.name }}</p>
            <p :class="$style.providerMeta">
              {{ provider.id }} · {{ provider.type }}
            </p>
            <p :class="$style.providerMeta">
              Linked at: {{ formatDate(provider.linkedAt) }}
            </p>
          </article>
        </div>
      </section>

      <section :class="[$style.card, $style.dangerCard]">
        <h2>Danger zone</h2>
        <p :class="$style.dangerHint">
          Deleting this user revokes active sessions and removes linked OAuth records. This action
          cannot be undone.
        </p>

        <p v-if="actionErrorMessage" :class="[$style.message, $style['message--error']]">
          {{ actionErrorMessage }}
        </p>

        <p v-if="user.role === 'admin'" :class="$style.dangerBlocked">
          Admin users cannot be deleted.
        </p>

        <button
          v-else
          type="button"
          :class="['btn', $style['btn--danger']]"
          :disabled="deletingUser || loading"
          @click="deleteUser"
        >
          {{ deletingUser ? 'Deleting user...' : 'Delete User' }}
        </button>
      </section>
    </template>
  </div>
</template>

<style module>
  .userPage {
    inline-size: 100%;
    display: grid;
    gap: var(--space-4);
  }

  .card {
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: var(--radius-lg);
    padding: var(--space-5);
  }

  .card h2 {
    font-size: 1.0625rem;
    font-weight: 650;
    margin-block-end: var(--space-3);
  }

  .metaGrid {
    display: grid;
    gap: var(--space-2);
  }

  .metaRow {
    display: grid;
    grid-template-columns: minmax(8rem, 11rem) minmax(0, 1fr);
    gap: var(--space-3);
    align-items: baseline;
    padding-block: var(--space-1);
  }

  .metaRow dt {
    color: var(--text-muted);
    font-size: 0.875rem;
  }

  .metaRow dd {
    margin: 0;
    color: var(--text);
    font-size: 0.9375rem;
  }

  .mono {
    font-family: var(--font-mono);
    word-break: break-all;
  }

  .providers {
    display: grid;
    gap: var(--space-3);
  }

  .providerCard {
    border: 1px solid var(--border);
    border-radius: var(--radius-md);
    padding: var(--space-3);
    display: grid;
    gap: var(--space-1);
  }

  .providerName {
    font-size: 0.9375rem;
    font-weight: 600;
    color: var(--text);
  }

  .providerMeta {
    font-size: 0.8125rem;
    color: var(--text-muted);
  }

  .empty {
    color: var(--text-muted);
    font-size: 0.9375rem;
  }

  .message {
    border-radius: var(--radius-md);
    padding: var(--space-3);
    font-size: 0.9375rem;
  }

  .message--error {
    background: oklch(65% 0.2 25 / 0.12);
    color: oklch(45% 0.2 25);
  }

  .message--muted {
    background: var(--surface);
    border: 1px solid var(--border);
    color: var(--text-muted);
  }

  .dangerCard {
    border-color: oklch(65% 0.2 25 / 0.25);
    background: oklch(98% 0.02 20 / 0.45);
    display: grid;
    gap: var(--space-3);
  }

  .dangerHint {
    color: var(--text-muted);
    font-size: 0.875rem;
  }

  .dangerBlocked {
    color: oklch(45% 0.2 25);
    font-size: 0.9375rem;
    font-weight: 500;
  }

  .btn--danger {
    inline-size: fit-content;
    background: var(--error);
    color: white;

    &:hover:not(:disabled) {
      background: oklch(from var(--error) calc(l - 0.06) c h);
    }
  }

  @media (max-width: 640px) {
    .card {
      padding: var(--space-4);
    }

    .metaRow {
      grid-template-columns: 1fr;
      gap: var(--space-1);
    }
  }
</style>
