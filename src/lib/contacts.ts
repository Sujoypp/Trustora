import { useCallback } from 'react'
import { getAddress, isAddress, type Address } from 'viem'
import { useLocalStore } from '@/lib/localStore'

export interface Contact {
  id: string
  name: string
  address: Address
}

const EMPTY: Contact[] = []
export const MAX_CONTACTS = 100
export const MAX_NAME = 32

function parse(raw: string): Contact[] {
  try {
    const value = JSON.parse(raw) as unknown
    if (!Array.isArray(value)) return EMPTY
    return value.filter(
      (c): c is Contact => typeof c === 'object' && c !== null && typeof (c as Contact).id === 'string' && typeof (c as Contact).name === 'string' && isAddress((c as Contact).address),
    )
  } catch {
    return EMPTY
  }
}

/** The wallet's saved contacts. They live only in this browser, one list per connected wallet. */
export function useContacts(owner: Address | undefined) {
  const [contacts, save] = useLocalStore<Contact[]>(owner ? `trustora:contacts:${owner.toLowerCase()}` : null, parse, EMPTY)

  /** Returns an error message, or null when the contact was saved. */
  const add = useCallback(
    (name: string, address: string): string | null => {
      const clean = name.trim().slice(0, MAX_NAME)
      if (!clean) return 'Enter a name for this contact.'
      if (!isAddress(address)) return 'That is not a valid wallet address.'
      const checksummed = getAddress(address)
      if (owner && checksummed.toLowerCase() === owner.toLowerCase()) return 'That is your own address.'
      if (contacts.some((c) => c.address.toLowerCase() === checksummed.toLowerCase())) return 'This address is already saved.'
      if (contacts.length >= MAX_CONTACTS) return `You can save up to ${MAX_CONTACTS} contacts.`
      save([...contacts, { id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, name: clean, address: checksummed }])
      return null
    },
    [contacts, owner, save],
  )

  const remove = useCallback((id: string) => save(contacts.filter((c) => c.id !== id)), [contacts, save])

  return { contacts, add, remove }
}
