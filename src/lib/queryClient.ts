import { QueryClient } from '@tanstack/react-query'

/**
 * One cache for the whole app, shared with the wallet window. Reads are fresh for 15 seconds, kept for
 * 5 minutes, and not refetched just because the tab regained focus. Hooks that need live data set their own interval.
 */
export const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 15_000, gcTime: 5 * 60_000, refetchOnWindowFocus: false, retry: 1 } },
})
