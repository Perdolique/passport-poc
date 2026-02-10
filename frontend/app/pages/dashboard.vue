<script setup lang="ts">
import { definePageMeta } from '#imports'
import { useAuth } from '~/composables/use-auth'

definePageMeta({
  middleware: 'auth',
  layout: 'authenticated',
})

const { user, isAdmin, isLoading, linkTwitch } = useAuth()
</script>

<template>
  <main :class="$style.dashboard">
    <PageHeader title="Dashboard" />

    <section :class="$style['dashboard__content']">
      <article :class="[$style['dashboard-card'], $style['profile-card']]">
        <p :class="$style['profile-card__eyebrow']">Account</p>

        <div :class="$style['profile-card__layout']">
          <div :class="$style['profile-card__identity']">
            <img
              v-if="user?.twitchUser?.profileImageUrl"
              :src="user.twitchUser.profileImageUrl"
              :alt="user.twitchUser.displayName"
              :class="$style['profile-card__avatar']"
            />
            <div
              v-else
              :class="[
                $style['profile-card__avatar'],
                $style['profile-card__avatar--placeholder'],
              ]"
            >
              👤
            </div>

            <div :class="$style['profile-card__meta']">
              <h2 :class="$style['profile-card__name']">
                {{ user?.nickname || 'Anonymous User' }}
              </h2>
              <p :class="$style['profile-card__id']">ID: {{ user?.id }}</p>
              <span
                :class="[
                  $style['role-badge'],
                  isAdmin ? $style['role-badge--admin'] : '',
                ]"
              >
                {{ isAdmin ? '👑 Admin' : '👤 User' }}
              </span>
            </div>
          </div>

          <div :class="$style['profile-card__auth']">
            <p :class="$style['profile-card__auth-label']">Authentication</p>

            <div v-if="user?.twitchUser" :class="$style['profile-card__connection']">
              <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <path d="M11.571 4.714h1.715v5.143H11.57zm4.715 0H18v5.143h-1.714zM6 0L1.714 4.286v15.428h5.143V24l4.286-4.286h3.428L22.286 12V0zm14.571 11.143l-3.428 3.428h-3.429l-3 3v-3H6.857V1.714h13.714Z"/>
              </svg>
              <span>Twitch connected</span>
            </div>

            <button
              v-else
              :class="[
                'btn',
                $style['profile-card__twitch-button'],
              ]"
              :disabled="isLoading"
              @click="linkTwitch"
            >
              <svg class="btn__icon" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <path d="M11.571 4.714h1.715v5.143H11.57zm4.715 0H18v5.143h-1.714zM6 0L1.714 4.286v15.428h5.143V24l4.286-4.286h3.428L22.286 12V0zm14.571 11.143l-3.428 3.428h-3.429l-3 3v-3H6.857V1.714h13.714Z"/>
              </svg>
              <span>Link Twitch Account</span>
            </button>
          </div>
        </div>
      </article>

      <NuxtLink
        v-if="isAdmin"
        to="/admin"
        :class="[
          $style['dashboard-card'],
          $style['dashboard-card--interactive'],
          $style['admin-panel-link'],
        ]"
      >
        <div :class="$style['admin-panel-link__icon']">
          ⚙️
        </div>
        <div :class="$style['admin-panel-link__content']">
          <p :class="$style['admin-panel-link__eyebrow']">Management</p>
          <h3 :class="$style['admin-panel-link__title']">Admin Panel</h3>
          <p :class="$style['admin-panel-link__description']">
            Manage authentication providers, OAuth clients, and system settings
          </p>
        </div>
        <div :class="$style['admin-panel-link__arrow']">
          →
        </div>
      </NuxtLink>
    </section>
  </main>
</template>

<style module>
  .dashboard {
    min-block-size: 100%;
  }

  .dashboard__content {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }

  .dashboard-card {
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: var(--radius-lg);
    padding: clamp(var(--space-4), 3vw, var(--space-6));
  }

  .dashboard-card--interactive {
    transition:
      border-color var(--transition-fast),
      box-shadow var(--transition-fast),
      background-color var(--transition-fast);

    &:hover {
      border-color: var(--primary);
      box-shadow: 0 0 0 3px oklch(from var(--primary) l c h / 0.1);
      background: color-mix(in oklab, var(--surface) 92%, var(--primary));
    }
  }

  .profile-card {
    display: grid;
    gap: var(--space-4);
  }

  .profile-card__eyebrow {
    font-size: 0.75rem;
    font-weight: 700;
    letter-spacing: 0.04em;
    text-transform: uppercase;
    color: var(--text-muted);
  }

  .profile-card__layout {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    gap: var(--space-5);
  }

  .profile-card__identity {
    display: flex;
    align-items: start;
    gap: var(--space-4);
    min-inline-size: 0;
  }

  .profile-card__avatar {
    inline-size: 4rem;
    block-size: 4rem;
    border-radius: 50%;
    object-fit: cover;
    flex-shrink: 0;

    &--placeholder {
      display: grid;
      place-items: center;
      background: var(--border);
      font-size: 1.5rem;
    }
  }

  .profile-card__meta {
    min-inline-size: 0;
    display: grid;
    gap: var(--space-2);
  }

  .profile-card__name {
    font-size: 1.25rem;
    font-weight: 650;
    color: var(--text);
  }

  .profile-card__id {
    color: var(--text-muted);
    font-size: 0.8125rem;
    font-family: var(--font-mono);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .role-badge {
    justify-self: start;
    display: inline-flex;
    align-items: center;
    gap: var(--space-1);
    padding: var(--space-1) var(--space-3);
    background: var(--border);
    color: var(--text);
    border-radius: var(--radius-md);
    font-size: 0.8125rem;
    font-weight: 600;

    &--admin {
      background: oklch(55% 0.2 25 / 0.15);
      color: oklch(45% 0.2 25);
    }
  }

  .profile-card__auth {
    display: grid;
    align-content: start;
    gap: var(--space-2);
    padding-inline-start: var(--space-5);
    border-inline-start: 1px solid var(--border);
    min-inline-size: 14rem;
  }

  .profile-card__auth-label {
    font-size: 0.75rem;
    font-weight: 700;
    letter-spacing: 0.04em;
    text-transform: uppercase;
    color: var(--text-muted);
  }

  .profile-card__connection {
    display: inline-flex;
    align-items: center;
    gap: var(--space-2);
    padding: var(--space-2) var(--space-3);
    border-radius: var(--radius-md);
    background: #9146ff20;
    color: #9146ff;
    font-size: 0.875rem;
    font-weight: 600;
    white-space: nowrap;

    & svg {
      inline-size: 1rem;
      block-size: 1rem;
      flex-shrink: 0;
    }
  }

  .profile-card__twitch-button {
    align-self: start;
    min-block-size: 2.875rem;
    padding-inline: var(--space-4);
    border: 1px solid transparent;
    background: #9146ff;
    color: white;
    font-weight: 600;
    white-space: nowrap;

    & :global(.btn__icon) {
      inline-size: 1rem;
      block-size: 1rem;
      flex-shrink: 0;
    }

    &:hover:not(:disabled) {
      background: #7c3aed;
    }

    &:disabled {
      opacity: 0.5;
      cursor: not-allowed;
    }
  }

  .admin-panel-link {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr) auto;
    align-items: center;
    gap: var(--space-4);
  }

  .admin-panel-link__icon {
    display: grid;
    place-items: center;
    inline-size: 3rem;
    block-size: 3rem;
    border-radius: var(--radius-md);
    border: 1px solid color-mix(in oklab, var(--primary) 30%, var(--border));
    background: color-mix(in oklab, var(--primary) 10%, var(--surface));
    font-size: 1.5rem;
    flex-shrink: 0;
  }

  .admin-panel-link__content {
    min-inline-size: 0;
    display: grid;
    gap: var(--space-1);
  }

  .admin-panel-link__eyebrow {
    font-size: 0.75rem;
    font-weight: 700;
    letter-spacing: 0.04em;
    text-transform: uppercase;
    color: var(--text-muted);
  }

  .admin-panel-link__title {
    font-size: 1.125rem;
    font-weight: 600;
    color: var(--text);
  }

  .admin-panel-link__description {
    font-size: 0.875rem;
    color: var(--text-muted);
    line-height: 1.45;
  }

  .admin-panel-link__arrow {
    font-size: 1.5rem;
    color: var(--text-muted);
    flex-shrink: 0;
    transition: transform var(--transition-fast);

    .admin-panel-link:hover & {
      transform: translateX(0.25rem);
    }
  }

  @media (max-width: 900px) {
    .profile-card__layout {
      grid-template-columns: 1fr;
      gap: var(--space-4);
    }

    .profile-card__auth {
      padding-inline-start: 0;
      padding-block-start: var(--space-3);
      border-inline-start: none;
      border-block-start: 1px solid var(--border);
    }

    .admin-panel-link {
      grid-template-columns: auto minmax(0, 1fr);
    }

    .admin-panel-link__arrow {
      display: none;
    }
  }

  @media (max-width: 560px) {
    .profile-card__avatar {
      inline-size: 3.25rem;
      block-size: 3.25rem;
    }

    .profile-card__twitch-button {
      inline-size: 100%;
      justify-content: center;
    }

    .admin-panel-link {
      gap: var(--space-3);
    }

    .admin-panel-link__icon {
      inline-size: 2.5rem;
      block-size: 2.5rem;
      font-size: 1.25rem;
    }
  }
</style>
