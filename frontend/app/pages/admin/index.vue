<script setup lang="ts">
import { definePageMeta } from '#imports'

definePageMeta({
  middleware: 'admin',
  layout: 'admin',
})
</script>

<template>
  <div :class="$style['admin-dashboard']">
    <PageHeader
      title="Administration"
      description="Choose a section to configure Passport behavior."
    />

    <section :class="$style['dashboard-grid']">
      <NuxtLink to="/admin/auth-providers" :class="$style['dashboard-card']">
        <div :class="$style['dashboard-card__icon']">🔑</div>
        <div :class="$style['dashboard-card__content']">
          <h2>Auth Providers</h2>
          <p>Enable or disable login methods like Anonymous and Twitch.</p>
        </div>
        <div :class="$style['dashboard-card__arrow']">→</div>
      </NuxtLink>

      <NuxtLink to="/admin/oauth-clients" :class="$style['dashboard-card']">
        <div :class="$style['dashboard-card__icon']">🧩</div>
        <div :class="$style['dashboard-card__content']">
          <h2>OAuth Clients</h2>
          <p>Register third-party apps that use “Sign in with Passport”.</p>
        </div>
        <div :class="$style['dashboard-card__arrow']">→</div>
      </NuxtLink>

      <NuxtLink to="/admin/users" :class="$style['dashboard-card']">
        <div :class="$style['dashboard-card__icon']">👥</div>
        <div :class="$style['dashboard-card__content']">
          <h2>Users</h2>
          <p>Search users by nickname and inspect linked providers.</p>
        </div>
        <div :class="$style['dashboard-card__arrow']">→</div>
      </NuxtLink>
    </section>
  </div>
</template>

<style module>
  .admin-dashboard {
    inline-size: 100%;
  }

  .dashboard-grid {
    display: grid;
    gap: var(--space-4);
  }

  .dashboard-card {
    display: flex;
    align-items: center;
    gap: var(--space-4);
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: var(--radius-lg);
    padding: var(--space-5);
    color: inherit;
    transition:
      border-color var(--transition-fast),
      box-shadow var(--transition-fast),
      transform var(--transition-fast);

    &:hover {
      border-color: var(--primary);
      box-shadow: 0 0 0 3px oklch(from var(--primary) l c h / 0.1);
      transform: translateY(-1px);
    }
  }

  .dashboard-card__icon {
    font-size: 2rem;
    inline-size: 3rem;
    text-align: center;
    flex-shrink: 0;
  }

  .dashboard-card__content {
    flex: 1;
  }

  .dashboard-card__content h2 {
    font-size: 1.125rem;
    font-weight: 600;
    margin-block-end: var(--space-1);
  }

  .dashboard-card__content p {
    color: var(--text-muted);
    font-size: 0.875rem;
  }

  .dashboard-card__arrow {
    font-size: 1.5rem;
    color: var(--text-muted);
    transition: transform var(--transition-fast);

    .dashboard-card:hover & {
      transform: translateX(0.2rem);
    }
  }

  @media (max-width: 768px) {
    .dashboard-card {
      align-items: flex-start;
    }
  }
</style>
