<script setup lang="ts">
import { definePageMeta } from '#imports'
import { $fetch, FetchError } from 'ofetch'
import { computed, onMounted, reactive, ref } from 'vue'

definePageMeta({
  middleware: 'admin',
  layout: 'admin',
})

interface OAuthClient {
  id: string;
  name: string;
  redirectUris: string[];
  createdAt: string;
  updatedAt: string;
}

interface CreateOAuthClientResponse {
  client: OAuthClient;
  clientSecret: string;
}

interface RevealedClientSecret {
  clientId: string;
  value: string;
  updatedAt: string;
}

const clients = ref<OAuthClient[]>([])
const loading = ref(true)
const creating = ref(false)
const rotatingClientId = ref<string | null>(null)
const deletingClientId = ref<string | null>(null)
const revealedSecretVisible = ref(false)
const errorMessage = ref<string | null>(null)
const successMessage = ref<string | null>(null)
const revealedClientSecret = ref<RevealedClientSecret | null>(null)

const form = reactive({
  id: '',
  name: '',
  redirectUris: '',
})

const clientsCountLabel = computed(() => {
  const total = clients.value.length

  if (total === 1) {
    return '1 app'
  }

  return `${total} apps`
})

function parseRedirectUris(rawValue: string): string[] {
  return rawValue
    .split('\n')
    .map((uri) => uri.trim())
    .filter((uri) => uri !== '')
}

function toLocaleDate(isoDate: string): string {
  return new Date(isoDate).toLocaleString()
}

function showRevealedSecret(secretPayload: RevealedClientSecret) {
  revealedClientSecret.value = secretPayload
  revealedSecretVisible.value = false
}

async function copyToClipboard(value: string, label: string) {
  errorMessage.value = null
  const browserNavigator = globalThis.navigator

  if (browserNavigator === undefined || browserNavigator.clipboard === undefined) {
    errorMessage.value = 'Clipboard API is unavailable in this browser'
    return
  }

  try {
    await browserNavigator.clipboard.writeText(value)
    successMessage.value = `${label} copied to clipboard`
  }
  catch {
    errorMessage.value = `Failed to copy ${label.toLowerCase()}`
  }
}

async function fetchClients() {
  loading.value = true
  errorMessage.value = null

  try {
    const data = await $fetch<{ clients: OAuthClient[] }>('/api/admin/oauth-clients', {
      credentials: 'include',
    })

    clients.value = data.clients
  }
  catch (error) {
    if (error instanceof FetchError) {
      errorMessage.value = error.data?.error || 'Failed to load OAuth clients'
    } else {
      errorMessage.value = 'Failed to load OAuth clients'
    }
  }
  finally {
    loading.value = false
  }
}

async function createClient() {
  errorMessage.value = null
  successMessage.value = null

  const redirectUris = parseRedirectUris(form.redirectUris)

  if (redirectUris.length === 0) {
    errorMessage.value = 'At least one redirect URI is required'
    return
  }

  creating.value = true

  try {
    const data = await $fetch<CreateOAuthClientResponse>('/api/admin/oauth-clients', {
      method: 'POST',
      credentials: 'include',
      body: {
        id: form.id.trim(),
        name: form.name.trim(),
        redirectUris,
      },
    })

    clients.value = [
      data.client,
      ...clients.value.filter((client) => client.id !== data.client.id),
    ]

    showRevealedSecret({
      clientId: data.client.id,
      value: data.clientSecret,
      updatedAt: data.client.updatedAt,
    })

    successMessage.value = `OAuth client "${data.client.id}" was created. Secret is shown once.`

    form.id = ''
    form.name = ''
    form.redirectUris = ''
  }
  catch (error) {
    if (error instanceof FetchError) {
      errorMessage.value = error.data?.error || 'Failed to create OAuth client'
    } else {
      errorMessage.value = 'Failed to create OAuth client'
    }
  }
  finally {
    creating.value = false
  }
}

async function rotateClientSecret(client: OAuthClient) {
  errorMessage.value = null
  successMessage.value = null

  const confirmFn = globalThis.confirm
  const shouldRotate = confirmFn?.(
    `Generate a new secret for "${client.id}"? The previous secret will stop working immediately.`,
  ) ?? false

  if (!shouldRotate) {
    return
  }

  rotatingClientId.value = client.id

  try {
    const data = await $fetch<{
      clientId: string;
      clientSecret: string;
      updatedAt: string;
    }>(`/api/admin/oauth-clients/${client.id}/rotate-secret`, {
      method: 'POST',
      credentials: 'include',
    })

    clients.value = clients.value.map((item) => {
      if (item.id !== client.id) {
        return item
      }

      return {
        ...item,
        updatedAt: data.updatedAt,
      }
    })

    showRevealedSecret({
      clientId: data.clientId,
      value: data.clientSecret,
      updatedAt: data.updatedAt,
    })

    successMessage.value = `New secret generated for "${data.clientId}". Previous secret is now invalid.`
  }
  catch (error) {
    if (error instanceof FetchError) {
      errorMessage.value = error.data?.error || 'Failed to rotate client secret'
    } else {
      errorMessage.value = 'Failed to rotate client secret'
    }
  }
  finally {
    rotatingClientId.value = null
  }
}

async function deleteClient(client: OAuthClient) {
  errorMessage.value = null
  successMessage.value = null

  const confirmFn = globalThis.confirm
  const shouldDelete = confirmFn?.(
    `Delete OAuth client "${client.id}"? This action cannot be undone and will invalidate all issued tokens for this client.`,
  ) ?? false

  if (!shouldDelete) {
    return
  }

  deletingClientId.value = client.id

  try {
    const data = await $fetch<{ success: boolean; clientId: string }>(
      `/api/admin/oauth-clients/${client.id}`,
      {
        method: 'DELETE',
        credentials: 'include',
      },
    )

    clients.value = clients.value.filter((item) => item.id !== data.clientId)

    if (revealedClientSecret.value?.clientId === data.clientId) {
      revealedClientSecret.value = null
    }

    successMessage.value = `OAuth client "${data.clientId}" was deleted`
  }
  catch (error) {
    if (error instanceof FetchError) {
      errorMessage.value = error.data?.error || 'Failed to delete OAuth client'
    } else {
      errorMessage.value = 'Failed to delete OAuth client'
    }
  }
  finally {
    deletingClientId.value = null
  }
}

onMounted(() => {
  void fetchClients()
})
</script>

<template>
  <div :class="$style['oauth-clients']">
    <PageHeader title="OAuth Clients">
      <template #description>
        Register third-party applications that can use "Sign in with Passport".
        New client secrets are generated once and cannot be recovered later.
      </template>
    </PageHeader>

    <div :class="$style['message-stack']">
      <p v-if="successMessage" :class="[$style.message, $style['message--success']]">
        {{ successMessage }}
      </p>

      <p v-if="errorMessage" :class="[$style.message, $style['message--error']]">
        {{ errorMessage }}
      </p>
    </div>

    <div :class="$style['oauth-clients__layout']">
      <section :class="[$style['create-client'], $style['card-block']]">
        <h2>Add Third-Party App</h2>
        <p :class="$style['section-hint']">
          Fill in a unique client ID and allowed callback URLs. A secret will be shown once after creation.
        </p>

        <form :class="$style['client-form']" @submit.prevent="createClient">
          <label :class="$style.field">
            <span :class="$style['field__label']">Client ID</span>
            <input
              v-model="form.id"
              :class="$style['field__input']"
              type="text"
              required
              maxlength="64"
              placeholder="example-app-local"
            >
          </label>

          <label :class="$style.field">
            <span :class="$style['field__label']">Display Name</span>
            <input
              v-model="form.name"
              :class="$style['field__input']"
              type="text"
              required
              maxlength="120"
              placeholder="Example App (Local)"
            >
          </label>

          <label :class="$style.field">
            <span :class="$style['field__label']">Redirect URIs (one per line)</span>
            <textarea
              v-model="form.redirectUris"
              :class="[$style['field__input'], $style['field__textarea']]"
              required
              rows="4"
              placeholder="http://localhost:1488/api/auth/callback"
            />
          </label>

          <button class="btn btn--primary" type="submit" :disabled="creating">
            {{ creating ? 'Creating...' : 'Create OAuth Client' }}
          </button>
        </form>
      </section>

      <section :class="[$style['clients-list'], $style['card-block']]">
        <div :class="$style['clients-list__header']">
          <h2>Registered Apps</h2>
          <span v-if="!loading" :class="$style['clients-list__count']">{{ clientsCountLabel }}</span>
        </div>

        <div v-if="loading" :class="$style.loading">
          Loading OAuth clients...
        </div>

        <p v-else-if="clients.length === 0" :class="$style['empty-state']">
          No OAuth clients yet. Add one above to start external login flows.
        </p>

        <div v-else :class="$style['clients-grid']">
          <article
            v-for="client in clients"
            :key="client.id"
            :class="$style['client-card']"
          >
            <header :class="$style['client-card__header']">
              <div>
                <h3>{{ client.name }}</h3>
                <code :class="$style['client-id']">{{ client.id }}</code>
              </div>
            </header>

            <div :class="$style['client-card__meta']">
              <p :class="$style['meta-item']">
                <span>Created</span>
                <strong>{{ toLocaleDate(client.createdAt) }}</strong>
              </p>
              <p :class="$style['meta-item']">
                <span>Updated</span>
                <strong>{{ toLocaleDate(client.updatedAt) }}</strong>
              </p>
            </div>

            <div :class="$style['client-card__actions']">
              <p :class="$style['client-card__hint']">
                Generate a new secret only when required. Previous values become invalid immediately.
              </p>

              <div :class="$style['client-card__buttons']">
                <button
                  type="button"
                  class="btn btn--primary btn--sm"
                  :disabled="rotatingClientId === client.id || deletingClientId === client.id"
                  @click="rotateClientSecret(client)"
                >
                  {{ rotatingClientId === client.id ? 'Generating...' : 'Generate Secret' }}
                </button>

                <button
                  type="button"
                  :class="['btn', 'btn--sm', $style['btn--danger']]"
                  :disabled="deletingClientId === client.id || rotatingClientId === client.id"
                  @click="deleteClient(client)"
                >
                  {{ deletingClientId === client.id ? 'Deleting...' : 'Delete App' }}
                </button>
              </div>
            </div>

            <div
              v-if="revealedClientSecret !== null && revealedClientSecret.clientId === client.id"
              :class="$style['client-card__secret']"
            >
              <p :class="$style['client-card__secret-note']">
                This secret is shown once. Save it now. It disappears after refresh.
              </p>

              <div :class="$style['secret-field']">
                <input
                  :class="$style['field__input']"
                  :type="revealedSecretVisible ? 'text' : 'password'"
                  :value="revealedClientSecret.value"
                  readonly
                >

                <div :class="$style['secret-actions']">
                  <button
                    type="button"
                    class="btn btn--ghost btn--sm"
                    @click="revealedSecretVisible = !revealedSecretVisible"
                  >
                    {{ revealedSecretVisible ? 'Hide' : 'Show' }}
                  </button>

                  <button
                    type="button"
                    class="btn btn--ghost btn--sm"
                    @click="copyToClipboard(revealedClientSecret.value, 'Client secret')"
                  >
                    Copy
                  </button>

                  <button
                    type="button"
                    class="btn btn--ghost btn--sm"
                    @click="revealedClientSecret = null"
                  >
                    Dismiss
                  </button>
                </div>
              </div>
            </div>

            <div :class="$style['client-card__redirects']">
              <p :class="$style['redirect-title']">Allowed redirect URIs</p>
              <ul :class="$style['redirect-list']">
                <li v-for="uri in client.redirectUris" :key="uri">
                  <code>{{ uri }}</code>
                </li>
              </ul>
            </div>
          </article>
        </div>
      </section>
    </div>
  </div>
</template>

<style module>
  .oauth-clients {
    inline-size: 100%;
    display: grid;
    gap: var(--space-5);
  }

  .message-stack {
    display: grid;
    gap: var(--space-2);
  }

  .message {
    border-radius: var(--radius-md);
    padding: var(--space-3) var(--space-4);
    font-weight: 500;
    border: 1px solid transparent;
  }

  .message--success {
    background: oklch(55% 0.2 145 / 0.12);
    border-color: oklch(55% 0.2 145 / 0.25);
    color: oklch(42% 0.18 145);
  }

  .message--error {
    background: oklch(55% 0.2 25 / 0.12);
    border-color: oklch(55% 0.2 25 / 0.25);
    color: oklch(42% 0.18 25);
  }

  .oauth-clients__layout {
    display: grid;
    gap: var(--space-4);
  }

  .card-block {
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: var(--radius-lg);
    padding: var(--space-5);
  }

  .create-client h2,
  .clients-list h2 {
    font-size: 1.25rem;
    font-weight: 600;
  }

  .section-hint {
    margin-block-start: var(--space-2);
    margin-block-end: var(--space-4);
    color: var(--text-muted);
    font-size: 0.875rem;
  }

  .client-form {
    display: grid;
    gap: var(--space-4);
  }

  .field {
    display: grid;
    gap: var(--space-2);
  }

  .field__label {
    font-size: 0.875rem;
    font-weight: 600;
    color: var(--text);
  }

  .field__input {
    background: var(--background);
    border: 1px solid var(--border);
    border-radius: var(--radius-md);
    color: var(--text);
    padding: var(--space-3);
    font-size: 0.9375rem;
    inline-size: 100%;

    &:focus {
      outline: none;
      border-color: var(--primary);
      box-shadow: 0 0 0 3px oklch(from var(--primary) l c h / 0.18);
    }
  }

  .field__textarea {
    min-block-size: 8rem;
    resize: vertical;
    font-family: var(--font-mono);
    font-size: 0.8125rem;
  }

  .clients-list {
    display: grid;
    gap: var(--space-4);
  }

  .clients-list__header {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    gap: var(--space-3);
  }

  .clients-list__count {
    color: var(--text-muted);
    font-size: 0.8125rem;
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.05em;
  }

  .loading,
  .empty-state {
    color: var(--text-muted);
    padding: var(--space-4);
    border: 1px dashed var(--border);
    border-radius: var(--radius-md);
  }

  .clients-grid {
    display: grid;
    gap: var(--space-4);
  }

  .client-card {
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: var(--radius-lg);
    padding: var(--space-4);
    display: grid;
    gap: var(--space-3);
  }

  .client-card__header h3 {
    font-size: 1.125rem;
    font-weight: 600;
    margin-block-end: var(--space-1);
  }

  .client-id {
    display: inline-flex;
    padding: var(--space-1) var(--space-2);
    border-radius: var(--radius-sm);
    background: var(--background);
    color: var(--text-muted);
    font-size: 0.75rem;
  }

  .client-card__meta {
    display: grid;
    gap: var(--space-2);
    color: var(--text-muted);
    font-size: 0.8125rem;
  }

  .meta-item {
    display: flex;
    justify-content: space-between;
    gap: var(--space-3);
  }

  .client-card__actions {
    display: grid;
    gap: var(--space-3);
    padding-block-start: var(--space-3);
    border-block-start: 1px solid var(--border);
  }

  .client-card__buttons {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
  }

  .client-card__hint {
    color: var(--text-muted);
    font-size: 0.8125rem;
  }

  .btn--danger {
    background: var(--error);
    color: white;

    &:hover:not(:disabled) {
      background: oklch(from var(--error) calc(l - 0.06) c h);
    }
  }

  .client-card__secret {
    display: grid;
    gap: var(--space-2);
    padding: var(--space-3);
    background: var(--background);
    border: 1px solid var(--border);
    border-radius: var(--radius-md);
  }

  .client-card__secret-note {
    color: var(--text-muted);
    font-size: 0.8125rem;
  }

  .secret-field {
    display: grid;
    gap: var(--space-2);
  }

  .secret-actions {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
  }

  .client-card__redirects {
    display: grid;
    gap: var(--space-2);
  }

  .redirect-title {
    font-size: 0.875rem;
    font-weight: 600;
  }

  .redirect-list {
    display: grid;
    gap: var(--space-2);
    list-style: none;
    padding: 0;
    margin: 0;
  }

  .redirect-list code {
    display: block;
    background: var(--background);
    border: 1px solid var(--border);
    border-radius: var(--radius-sm);
    padding: var(--space-2);
    font-size: 0.8125rem;
    word-break: break-all;
  }

  @media (min-width: 1080px) {
    .oauth-clients__layout {
      grid-template-columns: minmax(0, 24rem) minmax(0, 1fr);
      align-items: start;
    }

    .create-client {
      position: sticky;
      inset-block-start: calc(var(--space-6) + 4rem);
    }
  }
</style>
