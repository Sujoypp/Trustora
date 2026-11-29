# TRUSTORA

**Non-custodial USDC payments and cross-chain liquidity on Arc Mainnet**

TRUSTORA is a payment app built for **Arc Mainnet** (chain ID 5042) and the **Circle USDC** ecosystem. It focuses on speed, transparency and self-custody: send USDC, create shareable payment requests, swap Circle-supported assets and bridge native USDC across chains from one interface.

Built with [Arc Studio](https://studio.arc.io)

## Live application and contract

- **Live app:** [trustora.site](https://trustora.site)
- **Network:** Arc Mainnet (chain ID 5042)
- **Payment contract:** `0x2cfE548823cD4e0dDaA69bAFD15f5bc1F32d6dDa`. Open it on the Arc Explorer from the Smart Contract Inspector. The contract has no owner and no fees. Whether its source is published as verified depends on the deployer submitting it on the explorer; the app only shows "verified" when the explorer reports it.

## Key features

- **Unified USDC balance:** your Arc Mainnet USDC with a USD, EUR or GBP display, a "Circle USDC Native" check, and a "USDC by chain" breakdown for Arc Mainnet, Ethereum, Base and Arbitrum.
- **Send, Receive and Payment Requests:** USDC transfers with quick amounts (10, 50, 100, MAX), saved contacts, a live USDC network fee estimate and a total cost preview. Receive with a QR code and one-click address copy, or create a payment request (amount plus memo) as a shareable link and message.
- **Circle Swap:** swap USDC, EURC and cirBTC on Arc Mainnet with a live rate, quick amounts and a fee preview, using Circle's App Kit.
- **CCTP Native USDC Bridge:** move native USDC between Arc Mainnet and other chains with Circle's Cross-Chain Transfer Protocol, tracked as Initiate, Attestation and Complete, with amount validation against your real source-chain balance.
- **Smart Contract Inspector:** the contract address with one-click copy, network, asset and custody metadata read from the chain, and an Arc Explorer link.
- **Transaction History and Receipts:** a chronological ledger that opens each payment as a slide-over digital receipt (status, amount, time, contract reference, transaction hash), with PDF receipts that carry a QR code and a link to the onchain proof page.
- **More tools:** Escrow & Agreements, Smart Invoices, Split Payments, Recurring Payments, Payment Links, Advanced Analytics, Transaction Intelligence, Wallet Trust Profiles, Onchain Proof, and the Trustora Score. Escrow, Invoices, Split and Recurring need their contracts deployed first (see below).

## Security principles

- **100% non-custodial:** you keep your keys and sign every transaction in your own wallet. The payment contract never holds funds.
- **USDC-first fee transparency:** fees on Arc Mainnet are paid in USDC and are dynamic, so every estimate says so.
- **Real data only:** balances, history and receipts are read from Arc Mainnet and Circle services. There are no mock balances or simulated transactions.
- **Review before you trust:** the contracts in `contracts/` were reviewed with automated and AI-assisted tools and have unit tests, but that is not an independent audit. Get one before they hold meaningful funds.
- **Lightweight interface:** CSS and SVG only, no 3D canvases, tuned for mobile browsers.

## Tech stack

React, TypeScript, Vite, Tailwind CSS, wagmi, viem, ConnectKit, Circle App Kit, Solidity (Foundry).

## Getting started locally

Prerequisites: [Bun](https://bun.sh) and, for the contracts, [Foundry](https://getfoundry.sh). The project uses Bun, so use it instead of npm.

```bash
git clone <your-github-repo-url>
cd <your-repo-folder>
bun install
bun run dev      # start the app on port 5173
bun run check    # lint and typecheck
bun run build    # production build
forge build      # compile the contracts in contracts/
forge test       # run the contract tests
```

## Environment variables

Copy `.env.example` to `.env` and fill in what you have deployed. Restart the dev server after changing `.env`, and add the same variables to your hosting provider before the next build.

- `VITE_TRUSTORA_PAY_ADDRESS_MAINNET`: your TrustoraPay contract on Arc Mainnet. Sending and history stay paused until it is set.
- `VITE_TRUSTORA_PAY_DEPLOY_BLOCK_MAINNET`: the block it was deployed at. History scans start here.
- `VITE_TRUSTORA_ESCROW_ADDRESS_MAINNET`: your `TrustoraEscrow` contract (escrow, milestone payments, trust agreements). The Escrow screen stays off until it is set.
- `VITE_TRUSTORA_FLOWS_ADDRESS_MAINNET`: your `TrustoraFlows` contract (invoices, split payments, recurring payments). Those screens stay off until it is set.
- `RPC_PROXY_BASE_URL`, `RPC_PROXY_TOKEN`, `RPC_PROXY_CHAINS`: provisioned by Arc Studio. Optional outside Arc Studio.

## Scripts

- `bun run test:logic`: checks the analytics, intelligence, notification and PDF logic.
- `bun run test:chain`: read-only checks against the real Arc Mainnet (chain id, Circle USDC, Multicall3, the payment router, cross-chain USDC reads, the history scan and the index file).
- `bun run index:router`: rebuilds `public/router-index.json`, every payment the router has emitted so far. The app loads it first and scans only the blocks since. Arc Mainnet's public RPC rejects log ranges above 10,000 blocks and allows about 3 requests per second, so run this before each deploy to keep first loads fast.
- `bun run deploy:escrow` and `bun run deploy:flows`: deployment scripts for the Escrow and Flows contracts (below).

## Deploying the Escrow contract (Arc Mainnet)

The Escrow screen stays off until `VITE_TRUSTORA_ESCROW_ADDRESS_MAINNET` points at a contract that passes every check. Arc Studio never deploys to mainnet, so you do this from your own machine and wallet. Every step costs real USDC and cannot be undone.

1. Review and test: `forge build` then `forge test`. Get an independent audit before it holds real funds.
2. Use a dedicated deployer wallet and fund it with a little USDC on Arc Mainnet (gas is paid in USDC; the dry run prints the maximum fee).
3. Dry run (sends nothing): `DEPLOYER_PRIVATE_KEY=0x... bun run deploy:escrow`. It checks that the RPC is chain 5042, that the Circle USDC address from the onchain registry answers as USDC with 6 decimals, and that the compiled artifact is current.
4. Deploy: `DEPLOYER_PRIVATE_KEY=0x... bun run deploy:escrow -- --broadcast --write-env`. You must type `DEPLOY TO MAINNET` in the terminal. The key is read only from that variable and is never printed or saved. After deploying, the script reads the contract back (code exists, `usdc()` equals the Circle USDC address) and writes the address to `.env`.
5. Remix instead of the script: compile `contracts/TrustoraEscrow.sol` with solc 0.8.28, optimizer on at 200 runs, EVM `cancun`, choose the `TrustoraEscrow` contract, and give the Circle USDC address on Arc as the only constructor argument. Then set the address by hand.
6. Set `VITE_TRUSTORA_ESCROW_ADDRESS_MAINNET`, restart the dev server, and add the same variable to your hosting provider.
7. Publish the source on the Arc Explorer ("Verify & publish") with the same compiler settings and the constructor argument the script prints.
8. Try a very small deal first: create, mark delivered, release, and refund paths.

`bun run deploy:flows` deploys the invoice, split and recurring contract the same way. `contracts/TrustoraPayV2.sol` (time-based protected escrow beside direct transfers) is a separate contract that is not deployed or wired into the app.

## Notes on data and privacy

- Saved contacts are kept in this browser only, one list per connected wallet.
- Desktop notifications work only while TRUSTORA is open in a tab; background push would need a server and is not included.
- Advanced Analytics, Transaction Intelligence and Wallet Trust Profiles read your confirmed payments and public onchain records. They need no extra contract.
