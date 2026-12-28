import { Suspense, lazy, useCallback, useEffect, useMemo, useState, type ReactElement } from 'react'
import { useAccount, useGasPrice } from 'wagmi'
import { toast } from 'sonner'
import { AppFooter } from '@/components/AppFooter'
import { ConnectionStatus } from '@/components/ConnectionStatus'
import { ErrorBoundary } from '@/components/ErrorBoundary'
import { Header } from '@/components/Header'
import { Sidebar } from '@/components/Sidebar'
import { PageSkeleton } from '@/components/states'
import { OverviewPage } from '@/pages/OverviewPage'
import { ConnectDialogHost } from '@/lib/connectModal'
import { LandingPage } from '@/pages/LandingPage'
import { useUsdcBalance } from '@/hooks/useUsdcBalance'
import { usePaymentHistory } from '@/hooks/usePaymentHistory'
import { usePendingTracker } from '@/hooks/usePendingTracker'
import { AppContext, type AppData } from '@/lib/appContext'
import { parsePaymentRequest } from '@/lib/paymentLink'
import { usePrefs } from '@/lib/prefs'
import {
  loadBridge,
  loadContract,
  loadDeals,
  loadEscrow,
  loadExchange,
  loadHistory,
  loadPassport,
  loadReceipt,
  loadLending, loadSettings,
  loadSwap,
  loadTrustScore,
  loadWallet,
  prefetchAllRoutes,
} from '@/lib/prefetch'
import { useGatewayLog } from '@/lib/gatewayLog'
import { navigate, useRoute } from '@/lib/router'
import { matchRoute } from '@/lib/routes'
import { CHAIN_ID, ROUTER_ADDRESS, type ReceiptData } from '@/lib/trustora'

// Only the Overview ships in the first bundle; every other screen is preloaded while the browser is idle.
const ExchangePage = lazy(loadExchange)
const ReceiptModal = lazy(loadReceipt)
const ContractPage = lazy(loadContract)
const SwapPage = lazy(loadSwap)
const WalletPage = lazy(loadWallet)
const EscrowPage = lazy(loadEscrow)
const DealsPage = lazy(loadDeals)
const TrustScorePage = lazy(loadTrustScore)
const PassportPage = lazy(loadPassport)
const BridgePage = lazy(loadBridge)
const HistoryPage = lazy(loadHistory)
const LendingPage = lazy(loadLending)
const SettingsPage = lazy(loadSettings)

const PAGES: Record<string, () => ReactElement> = {
  '/': () => <OverviewPage />,
  '/wallet': () => <WalletPage />,
  '/escrow': () => <EscrowPage />,
  '/deals': () => <DealsPage />,
  '/trust-score': () => <TrustScorePage />,
  '/passport': () => <PassportPage />,
  '/send': () => <ExchangePage />,
  '/receive': () => <ExchangePage />,
  '/swap': () => <SwapPage />,
  '/bridge': () => <BridgePage />,
  '/lending': () => <LendingPage />,
  '/contract': () => <ContractPage />,
  '/activity': () => <HistoryPage />,
  '/settings': () => <SettingsPage />,
}

export default function App() {
  const { address, isConnected, status } = useAccount()
  const { balance, isLoading: balanceLoading, refetch } = useUsdcBalance(address)
  const scan = usePaymentHistory(address)
  const gatewayLog = useGatewayLog(address)
  const history = useMemo(() => ({ ...scan, payments: [...scan.payments, ...gatewayLog.payments].sort((a, b) => b.timestamp - a.timestamp) }), [scan, gatewayLog.payments])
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
  const enter = useCallback((to?: string) => {
    try {
      localStorage.setItem('trustora:entered', '1')
    } catch {
      // Private mode: the choice only lasts for this visit.
    }
    setEntered(true)
    if (to) navigate(to)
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
      <ConnectDialogHost />
      {showLanding ? (
        <LandingPage onEnter={enter} />
      ) : (
      <div className="min-h-dvh">
          <div className="relative z-10">
        <Header />
        <Sidebar />

        <main className="mx-auto max-w-[1240px] px-5 pb-28 pt-[96px] sm:px-8 md:pb-16 md:pl-[96px] lg:pl-[272px]">
          <ConnectionStatus />
          <ErrorBoundary resetKey={pageKey}>
            <div key={pageKey} className="anim-enter">
              <Suspense fallback={<PageSkeleton />}>{page}</Suspense>
            </div>
          </ErrorBoundary>
          <AppFooter />
        </main>

        {receipt && (
          <Suspense fallback={null}>
            <ReceiptModal receipt={receipt} onClose={() => setReceipt(null)} />
          </Suspense>
        )}
        </div>
      </div>
      )}
    </AppContext.Provider>
  )
}
