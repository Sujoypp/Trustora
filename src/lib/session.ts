/** Remembers that the person chose to disconnect, so the app does not tell them their wallet was "lost". */
let intentional = false
export const markIntentionalDisconnect = () => {
  intentional = true
}
/** True once after an intentional disconnect. */
export const consumeIntentionalDisconnect = () => {
  const was = intentional
  intentional = false
  return was
}
