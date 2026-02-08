<script setup lang="ts">
import { definePageMeta, navigateTo, useRoute } from '#imports'
import { $fetch, FetchError } from 'ofetch'
import { computed, onMounted, ref } from 'vue'

definePageMeta({
  middleware: 'admin',
  layout: 'admin',
})

interface AdminUserSummary {
  id: string;
  nickname: string;
  role: 'user' | 'admin';
  createdAt: string;
}

const users = ref<AdminUserSummary[]>([])
const searchInput = ref('')
const activeQuery = ref('')
const loading = ref(true)
const searching = ref(false)
const errorMessage = ref<string | null>(null)
const route = useRoute()

const successMessage = computed(() => {
  const { deletedUserId } = route.query

  if (typeof deletedUserId !== 'string') {
    return null
  }

  const trimmedUserId = deletedUserId.trim()

  if (trimmedUserId === '') {
    return null
  }

  return `User "${trimmedUserId}" was deleted`
})

const listTitle = computed(() => {
  if (activeQuery.value === '') {
    return 'Latest 10 users'
  }

  return `Search results for "${activeQuery.value}"`
})

const emptyStateMessage = computed(() => {
  if (activeQuery.value === '') {
    return 'No users found yet.'
  }

  return 'No users matched this nickname.'
})

function formatDate(isoDate: string): string {
  return new Date(isoDate).toLocaleString()
}

async function fetchUsers(): Promise<void> {
  errorMessage.value = null

  if (loading.value) {
    searching.value = false
  } else {
    searching.value = true
  }

  try {
    const query = activeQuery.value === '' ? undefined : { 'q': activeQuery.value }
    const data = await $fetch<{ users: AdminUserSummary[] }>('/api/admin/users', {
      credentials: 'include',
      query,
    })

    users.value = data.users
  } catch (error) {
    if (error instanceof FetchError) {
      errorMessage.value = error.data?.error || 'Failed to load users'
    } else {
      errorMessage.value = 'Failed to load users'
    }
  } finally {
    loading.value = false
    searching.value = false
  }
}

async function submitSearch(): Promise<void> {
  activeQuery.value = searchInput.value.trim()
  await fetchUsers()
}

async function clearSearch(): Promise<void> {
  searchInput.value = ''
  activeQuery.value = ''
  await fetchUsers()
}

async function openUserDetails(id: string): Promise<void> {
  const normalizedId = id.trim()

  if (normalizedId === '') {
    return
  }

  await navigateTo(`/admin/users/${encodeURIComponent(normalizedId)}`)
}

onMounted(() => {
  void fetchUsers()
})
</script>

<template>
  <div :class="$style.usersPage">
    <PageHeader
      title="Users"
      description="Search users by nickname or browse the most recently created accounts."
    />

    <section :class="$style.controls">
      <form :class="$style.searchForm" @submit.prevent="submitSearch">
        <label :class="$style.field">
          <span :class="$style.fieldLabel">Nickname</span>
          <input
            v-model="searchInput"
            :class="$style.fieldInput"
            type="text"
            maxlength="64"
            placeholder="brisk-otter"
          >
        </label>

        <div :class="$style.actions">
          <button class="btn btn--primary" type="submit" :disabled="searching">
            {{ searching ? 'Searching...' : 'Search' }}
          </button>
          <button class="btn btn--ghost" type="button" :disabled="searching" @click="clearSearch">
            Reset
          </button>
        </div>
      </form>
    </section>

    <section :class="$style.listBlock">
      <header :class="$style.listHeader">
        <h2>{{ listTitle }}</h2>
        <span :class="$style.count">{{ users.length }} result(s)</span>
      </header>

      <p v-if="successMessage !== null" :class="[$style.message, $style['message--success']]">
        {{ successMessage }}
      </p>

      <p v-if="errorMessage" :class="[$style.message, $style['message--error']]">
        {{ errorMessage }}
      </p>

      <p v-else-if="loading" :class="[$style.message, $style['message--muted']]">
        Loading users...
      </p>

      <p v-else-if="users.length === 0" :class="[$style.message, $style['message--muted']]">
        {{ emptyStateMessage }}
      </p>

      <div v-else :class="$style.grid">
        <button
          v-for="item in users"
          :key="item.id"
          type="button"
          :class="$style.userCard"
          @click="openUserDetails(item.id)"
        >
          <p :class="$style.nickname">{{ item.nickname }}</p>
          <p :class="$style.meta">ID: {{ item.id }}</p>
          <div :class="$style.footer">
            <span :class="$style.role">{{ item.role }}</span>
            <time :datetime="item.createdAt">{{ formatDate(item.createdAt) }}</time>
          </div>
        </button>
      </div>
    </section>
  </div>
</template>

<style module>
  .usersPage {
    inline-size: 100%;
    display: grid;
    gap: var(--space-4);
  }

  .controls,
  .listBlock {
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: var(--radius-lg);
    padding: var(--space-5);
  }

  .searchForm {
    display: grid;
    gap: var(--space-3);
  }

  .field {
    display: grid;
    gap: var(--space-2);
  }

  .fieldLabel {
    font-size: 0.8125rem;
    font-weight: 600;
    color: var(--text-muted);
  }

  .fieldInput {
    inline-size: 100%;
    min-block-size: 2.75rem;
    border: 1px solid var(--border);
    border-radius: var(--radius-md);
    padding-inline: var(--space-3);
    background: var(--background);
    color: var(--text);
  }

  .actions {
    display: flex;
    gap: var(--space-2);
    flex-wrap: wrap;
  }

  .listHeader {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    gap: var(--space-2);
    margin-block-end: var(--space-3);
  }

  .listHeader h2 {
    font-size: 1.125rem;
    font-weight: 600;
  }

  .count {
    color: var(--text-muted);
    font-size: 0.875rem;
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

  .message--success {
    background: oklch(55% 0.2 145 / 0.12);
    color: oklch(42% 0.18 145);
    border: 1px solid oklch(55% 0.2 145 / 0.25);
  }

  .message--muted {
    background: var(--background);
    color: var(--text-muted);
  }

  .grid {
    display: grid;
    gap: var(--space-3);
  }

  .userCard {
    display: grid;
    gap: var(--space-1);
    inline-size: 100%;
    text-align: start;
    cursor: pointer;
    padding: var(--space-4);
    border: 1px solid var(--border);
    border-radius: var(--radius-md);
    transition:
      border-color var(--transition-fast),
      box-shadow var(--transition-fast);

    &:hover {
      border-color: var(--primary);
      box-shadow: 0 0 0 3px oklch(from var(--primary) l c h / 0.08);
    }
  }

  .nickname {
    font-size: 1rem;
    font-weight: 650;
    color: var(--text);
  }

  .meta {
    color: var(--text-muted);
    font-size: 0.8125rem;
    font-family: var(--font-mono);
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .footer {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: var(--space-2);
    margin-block-start: var(--space-2);
    color: var(--text-muted);
    font-size: 0.8125rem;
  }

  .role {
    text-transform: uppercase;
    letter-spacing: 0.03em;
    font-weight: 600;
  }

  @media (max-width: 640px) {
    .controls,
    .listBlock {
      padding: var(--space-4);
    }

    .footer {
      flex-direction: column;
      align-items: flex-start;
    }
  }
</style>
