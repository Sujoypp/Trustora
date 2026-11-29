import { Suspense, lazy, useCallback, useEffect, useMemo, useState, type ReactElement } from 'react'
import { useAccount, useGasPrice } from 'wagmi'
import { toast } from 'sonner'
import { AppFooter } from '@/components/AppFooter'
import { ConnectionStatus } from '@/components/ConnectionStatus'
import { ErrorBoundary } from '@/components/ErrorBoundary'
import { Header } from '@/components/Header'
import { BrandMark } from '@/components/Logo'
import { Sidebar } from '@/components/Sidebar'
import { ReceiptModal } from '@/components/ReceiptModal'
import { DashboardPage } from '@/pages/DashboardPage'
import { LandingPage } from '@/pages/LandingPage'
import { useUsdcBalance } from '@/hooks/useUsdcBalance'
import { usePaymentHistory } from '@/hooks/usePaymentHistory'
import { usePendingTracker } from '@/hooks/usePendingTracker'
import { AppContext, type AppData } from '@/lib/appContext'
import { parsePaymentRequest } from '@/lib/paymentLink'
import { usePrefs } from '@/lib/prefs'
import {
  loadAnalytics,
  loadBridge,
  loadInsights,
  loadProfile,
  loadEscrow,
  loadInvoices,
  loadLinks,
  loadProof,
  loadRecurring,
  loadSplit,
  loadContract,
  loadExchange,
  loadHistory,
  loadSettings,
  loadSwap,
  loadVault,
  prefetchAllRoutes,
} from '@/lib/prefetch'
import { navigate, useRoute } from '@/lib/router'
import { matchRoute } from '@/lib/routes'
import { CHAIN_ID, ROUTER_ADDRESS, type ReceiptData } from '@/lib/trustora'

// Only the Dashboard ships in the first bundle; every other screen is preloaded while the browser is idle.
const ExchangePage = lazy(loadExchange)
const ContractPage = lazy(loadContract)
const SwapPage = lazy(loadSwap)
const BridgePage = lazy(loadBridge)
const EscrowPage = lazy(loadEscrow)
const InvoicesPage = lazy(loadInvoices)
const LinksPage = lazy(loadLinks)
const SplitPage = lazy(loadSplit)
const RecurringPage = lazy(loadRecurring)
const ProofPage = lazy(loadProof)
const AnalyticsPage = lazy(loadAnalytics)
const InsightsPage = lazy(loadInsights)
const ProfilePage = lazy(loadProfile)
const HistoryPage = lazy(loadHistory)
const SettingsPage = lazy(loadSettings)
const SecurityVaultPage = lazy(loadVault)

function PageFallback() {
  return (
    <div className="flex min-h-[40vh] items-center justify-center" role="status" aria-live="polite">
      <BrandMark className="size-16" />
      <span className="sr-only">Loading</span>
    </div>
  )
}

const PAGES: Record<string, () => ReactElement> = {
  '/': () => <DashboardPage />,
  '/send': () => <ExchangePage />,
  '/receive': () => <ExchangePage />,
  '/swap': () => <SwapPage />,
  '/bridge': () => <BridgePage />,
  '/escrow': () => <EscrowPage />,
  '/invoices': () => <InvoicesPage />,
  '/links': () => <LinksPage />,
  '/split': () => <SplitPage />,
  '/recurring': () => <RecurringPage />,
  '/proof': () => <ProofPage />,
  '/analytics': () => <AnalyticsPage />,
  '/insights': () => <InsightsPage />,
  '/profile': () => <ProfilePage />,
  '/contract': () => <ContractPage />,
  '/vault': () => <SecurityVaultPage />,
  '/history': () => <HistoryPage />,
  '/settings': () => <SettingsPage />,
}

export default function App() {
  const { address, isConnected, status } = useAccount()
  const { balance, isLoading: balanceLoading, refetch } = useUsdcBalance(address)
  const history = usePaymentHistory(address)
  const [prefs, setPrefs] = usePrefs()
  const { data: gasPrice } = useGasPrice({ chainId: CHAIN_ID, query: { refetchInterval: 30_000 } })
  const [receipt, setReceipt] = useState<ReceiptData | null>(null)
  const route = useRoute()
  const def = matchRoute(route.path)

  // A shared payment link opens at "/" with its details in the query: take the visitor to the send form.
  useEffect(() => {
    if (route.path === '/' && parsePaymentRequest(route.search)) {
      navigate(`/send${route.search}`, { replace: true })
    } else if (!def) {
      navigate('/', { replace: true })
    }
  }, [route.path, route.search, def])

  useEffect(() => {
    prefetchAllRoutes()
  }, [])

  // Tell people when their connection drops instead of letting requests fail silently.
  useEffect(() => {
    const offline = () => toast.error('You are offline', { description: 'Payments and balances pause until your connection returns.', id: 'offline', duration: Infinity })
    const online = () => {
      toast.dismiss('offline')
      toast.success('Back online', { id: 'online' })
    }
    if (!navigator.onLine) offline()
    window.addEventListener('offline', offline)
    window.addEventListener('online', online)
    return () => {
      window.removeEventListener('offline', offline)
      window.removeEventListener('online', online)
    }
  }, [])

  const { refresh, addConfirmed } = history
  const onTracked = useCallback(() => {
    void refetch()
    void refresh()
  }, [refetch, refresh])
  const { pending, onPending, onSettled } = usePendingTracker(address, onTracked)
  const onSuccess = useCallback(
    (data: ReceiptData) => {
      setReceipt(data)
      // History shows the confirmed payment right away; the scan later finds the same event and does not repeat it.
      if (data.logIndex !== undefined) {
        addConfirmed({
          id: `${data.txHash}-${data.logIndex}`,
          txHash: data.txHash,
          blockNumber: data.blockNumber,
          logIndex: data.logIndex,
          sender: data.sender,
          recipient: data.recipient,
          direction: data.recipient.toLowerCase() === data.sender.toLowerCase() ? 'self' : 'sent',
          rail: data.rail,
          amountRaw: data.amountRaw,
          note: data.note,
          timestamp: data.timestamp,
          status: 'confirmed',
        })
      }
      void refetch()
      void refresh()
    },
    [refetch, refresh, addConfirmed],
  )

  // Visitors with no wallet and no link parameters see the landing page; "Launch App" remembers the choice.
  const [entered, setEntered] = useState(() => {
    try {
      return localStorage.getItem('trustora:entered') === '1'
    } catch {
      return false
    }
  })
  const enter = useCallback(() => {
    try {
      localStorage.setItem('trustora:entered', '1')
    } catch {
      // Private mode: the choice only lasts for this visit.
    }
    setEntered(true)
  }, [])
  const showLanding = route.path === '/' && !route.search && status === 'disconnected' && !entered

  const remaining = history.progress ? history.progress.head - history.progress.scanned : 0n
  const syncLabel =
    !isConnected || !ROUTER_ADDRESS ? 'Idle' : history.error ? 'Retrying' : remaining > 50n ? 'Syncing' : 'Live'

  const refreshBalance = useCallback(() => {
    void refetch()
  }, [refetch])

  // Memoized so a page only re-renders when something it reads actually changed.
  const data: AppData = useMemo(
    () => ({
      address,
      isConnected,
      balance,
      balanceLoading,
      history,
      pending,
      onPending,
      onSettled,
      onSuccess,
      openReceipt: setReceipt,
      refreshBalance,
      prefs,
      setPrefs,
      gasPrice,
      syncLabel,
    }),
    [address, isConnected, balance, balanceLoading, history, pending, onPending, onSettled, onSuccess, refreshBalance, prefs, setPrefs, gasPrice, syncLabel],
  )

  // /send and /receive are one screen (Receive is a modal on top), so opening it keeps the send form as typed.
  const isExchange = route.path === '/send' || route.path === '/receive'
  const pageKey = isExchange ? '/send' : `${route.path}:${route.idx}`
  const page = (PAGES[route.path] ?? PAGES['/'])()

  return (
    <AppContext.Provider value={data}>
      {showLanding ? (
        <LandingPage onEnter={enter} />
      ) : (
      <div className="min-h-dvh">
          <div className="relative z-10">
        <Header />
        <Sidebar />

        <main className="mx-auto max-w-[1240px] px-4 pb-28 pt-[88px] sm:px-6 md:pb-12 md:pl-[96px] lg:pl-[272px]">
          <ConnectionStatus />
          <ErrorBoundary resetKey={pageKey}>
            <div key={pageKey} className="anim-enter">
              <Suspense fallback={<PageFallback />}>{page}</Suspense>
            </div>
          </ErrorBoundary>
          <AppFooter />
        </main>

        <ReceiptModal receipt={receipt} onClose={() => setReceipt(null)} />
        </div>
      </div>
      )}
    </AppContext.Provider>
  )
}
