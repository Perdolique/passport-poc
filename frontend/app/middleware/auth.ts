import { defineNuxtRouteMiddleware, navigateTo } from '#app'
import { useAuth } from '~/composables/use-auth'

/**
 * Auth middleware - protects routes that require authentication.
 * Redirects to /login if no active session.
 * SSR-compatible version.
 */
export default defineNuxtRouteMiddleware(async (to) => {
  const { user, isLoading, fetchSession } = useAuth()

  // Wait for loading to complete
  if (isLoading.value) {
    return
  }

  // Fetch session if not loaded yet
  if (user.value === null) {
    await fetchSession()
  }

  // Redirect to login if still no user
  if (user.value === null) {
    return navigateTo({
      path: '/login',
      query: {
        redirect: to.fullPath,
      },
    })
  }
})
