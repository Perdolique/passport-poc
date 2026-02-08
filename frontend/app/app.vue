<script setup lang="ts">
import { navigateTo, useRoute } from '#app'
import { computed, onMounted } from 'vue'
import { useAuth } from '~/composables/use-auth'

const { user, isLoggedIn, isAdmin, fetchSession, logout } = useAuth()
const route = useRoute()

// Fetch session on app mount (client-side only for SSR)
onMounted(() => {
  void fetchSession()
})

// Don't show header on login page or auth callback page
const showHeader = computed(() => route.path !== '/login' && !route.path.startsWith('/auth/'))

async function handleLogout() {
  await logout()
  navigateTo('/login')
}
</script>

<template>
  <div :class="$style['app-shell']">
    <NuxtRouteAnnouncer />

    <!-- Global Navigation Header -->
    <header v-if="showHeader && isLoggedIn" :class="$style['app-header']">
      <div :class="$style['app-header__container']">
        <NuxtLink to="/" :class="$style['app-header__logo']">
          🔐 Passport
        </NuxtLink>

        <nav :class="$style['app-header__nav']">
          <NuxtLink to="/dashboard" :class="$style['app-header__link']">
            Dashboard
          </NuxtLink>
          <NuxtLink v-if="isAdmin" to="/admin" :class="$style['app-header__link']">
            Admin Panel
          </NuxtLink>
        </nav>

        <div :class="$style['app-header__user']">
          <div :class="$style['app-header__user-info']">
            <img
              v-if="user?.twitchUser?.profileImageUrl"
              :src="user.twitchUser.profileImageUrl"
              :alt="user.twitchUser.displayName"
              :class="$style['app-header__avatar']"
            />
            <div v-else :class="[$style['app-header__avatar'], $style['app-header__avatar--placeholder']]">
              👤
            </div>
            <span :class="$style['app-header__username']">
              {{ user?.nickname || 'Anonymous' }}
            </span>
          </div>

          <span
            :class="[
              $style['app-header__role-badge'],
              isAdmin ? $style['app-header__role-badge--admin'] : '',
            ]"
          >
            {{ isAdmin ? 'Admin' : 'User' }}
          </span>

          <button :class="['btn', 'btn--ghost', $style['btn--sm']]" @click="handleLogout">
            Sign out
          </button>
        </div>
      </div>
    </header>

    <div :class="$style['app-content-scroll']">
      <NuxtLayout>
        <NuxtPage />
      </NuxtLayout>
    </div>
  </div>
</template>

<style module>
  .app-shell {
    block-size: 100dvh;
    min-block-size: 100dvh;
    display: flex;
    flex-direction: column;
    overflow: hidden;
  }

  .app-content-scroll {
    flex: 1;
    min-block-size: 0;
    overflow-y: auto;
    overflow-x: hidden;
  }

  .app-header {
    background: var(--surface);
    border-block-end: 1px solid var(--border);
    padding-block: var(--space-3);
    position: sticky;
    inset-block-start: 0;
    z-index: 100;
  }

  .app-header__container {
    max-inline-size: 80rem;
    margin-inline: auto;
    padding-inline: clamp(var(--space-3), 3vw, var(--space-5));
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    grid-template-areas:
      'logo user'
      'nav nav';
    align-items: center;
    column-gap: var(--space-3);
    row-gap: var(--space-3);
  }

  .app-header__logo {
    grid-area: logo;
    font-size: 1.125rem;
    font-weight: 700;
    color: var(--text);
    transition: color var(--transition-fast);

    &:hover {
      color: var(--primary);
    }
  }

  .app-header__nav {
    grid-area: nav;
    display: flex;
    gap: var(--space-2);
    overflow-x: auto;
    white-space: nowrap;
    scrollbar-width: thin;
  }

  .app-header__link {
    flex: 0 0 auto;
    padding: var(--space-2) var(--space-3);
    border-radius: var(--radius-md);
    color: var(--text-muted);
    font-weight: 500;
    font-size: 0.9375rem;
    transition:
      color var(--transition-fast),
      background-color var(--transition-fast);

    &:hover {
      color: var(--text);
      background-color: var(--background);
    }

    &:global(.router-link-active) {
      color: var(--primary);
      background-color: oklch(from var(--primary) l c h / 0.1);
    }
  }

  .app-header__user {
    grid-area: user;
    justify-self: end;
    display: flex;
    align-items: center;
    gap: var(--space-2);
    min-inline-size: 0;
  }

  .app-header__user-info {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    min-inline-size: 0;
  }

  .app-header__avatar {
    inline-size: 2rem;
    block-size: 2rem;
    border-radius: 50%;
    object-fit: cover;

    &--placeholder {
      display: grid;
      place-items: center;
      background: var(--border);
      font-size: 1rem;
    }
  }

  .app-header__username {
    font-size: 0.875rem;
    font-weight: 500;
    color: var(--text);
    max-inline-size: 9rem;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .app-header__role-badge {
    padding: var(--space-1) var(--space-2);
    border-radius: var(--radius-sm);
    font-size: 0.75rem;
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.025em;
    background: var(--border);
    color: var(--text-muted);

    &--admin {
      background: oklch(55% 0.2 25 / 0.15);
      color: oklch(45% 0.2 25);
    }
  }

  .btn--sm {
    padding: var(--space-2) var(--space-3);
    font-size: 0.875rem;
    white-space: nowrap;
  }

  @media (max-width: 640px) {
    .app-header__username,
    .app-header__role-badge {
      display: none;
    }

    .app-header__container {
      row-gap: var(--space-2);
    }
  }

  @media (min-width: 900px) {
    .app-header__container {
      display: flex;
      gap: var(--space-6);
    }

    .app-header__nav {
      margin-inline-start: auto;
      overflow: visible;
      white-space: normal;
    }
  }
</style>
