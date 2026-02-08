// oxlint-disable no-undef
export default defineNuxtConfig({
  compatibilityDate: '2026-01-31',

  future: {
    compatibilityVersion: 5,
  },

  experimental: {
    nitroAutoImports: true,
  },

  devServer: {
    port: 1488,
  },

  devtools: {
    enabled: true,
  },

  runtimeConfig: {
    passportBaseUrl: 'http://localhost:8787',
    passportClientId: 'test-app-local',
    passportClientSecret: 'test-app-local-secret',
    passportRedirectUri: 'http://localhost:1488/api/auth/callback',
  },

  app: {
    head: {
      title: 'Test App — Passport OAuth',
      meta: [
        { charset: 'utf8' },
        { name: 'viewport', content: 'width=device-width, initial-scale=1' },
      ],
      htmlAttrs: {
        lang: 'en',
      },
    },
  },

  imports: {
    autoImport: false,
  },

  css: ['~/assets/css/main.css'],

  typescript: {
    strict: true,
    typeCheck: true,
  },
})
