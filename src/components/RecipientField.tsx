import { useState } from 'react'
import { useAccount } from 'wagmi'
import { BookUser, Check, Clipboard, Trash2, UserRound } from 'lucide-react'
import { isAddress } from 'viem'
import { MAX_NAME, useContacts } from '@/lib/contacts'
import { shortAddress } from '@/lib/format'

interface Props {
  value: string
  onChange: (value: string) => void
  disabled?: boolean
}

/** Recipient input: paste an address or pick a saved contact, and save a new address as a contact. */
export function RecipientField({ value, onChange, disabled }: Props) {
  const { address } = useAccount()
  const { contacts, add, remove } = useContacts(address)
  const [open, setOpen] = useState(false)
  const [name, setName] = useState('')
  const [error, setError] = useState<string | null>(null)

  const paste = async () => {
    try {
      onChange((await navigator.clipboard.readText()).trim())
    } catch {
      // clipboard permission denied: typing or pasting by hand still works
    }
  }

  const typed = value.trim()
  const saved = contacts.find((c) => c.address.toLowerCase() === typed.toLowerCase())
  const canSave = Boolean(address) && isAddress(typed) && !saved

  const save = () => {
    const problem = add(name, typed)
    setError(problem)
    if (!problem) setName('')
  }

  return (
    <div>
      <span className="mb-1.5 flex items-center justify-between text-xs font-semibold uppercase tracking-[0.08em]" style={{ color: 'var(--subtle)' }}>
        Recipient
        {saved && (
          <span className="flex items-center gap-1 normal-case tracking-normal" style={{ color: 'var(--emerald)' }}>
            <Check className="size-3.5" aria-hidden="true" /> {saved.name}
          </span>
        )}
      </span>
      <div className="glass-inner flex items-center gap-1.5 rounded-2xl pl-4 pr-2">
        <UserRound className="size-4 shrink-0" style={{ color: 'var(--accent)' }} />
        <input
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="0x..."
          aria-label="Recipient wallet address"
          spellCheck={false}
          autoComplete="off"
          disabled={disabled}
          className="mono min-h-12 min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-[var(--subtle)]"
        />
        {address && (
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            disabled={disabled}
            aria-expanded={open}
            aria-label="Saved contacts"
            title="Saved contacts"
            className="ghost-btn flex size-10 shrink-0 items-center justify-center rounded-xl border"
            style={{ borderColor: open ? 'var(--border-hot)' : 'var(--border)', color: open ? 'var(--teal)' : 'var(--muted)' }}
          >
            <BookUser className="size-4" />
          </button>
        )}
        <button
          type="button"
          onClick={() => void paste()}
          disabled={disabled}
          aria-label="Paste address"
          title="Paste"
          className="ghost-btn flex size-10 shrink-0 items-center justify-center rounded-xl border"
          style={{ borderColor: 'var(--border)', color: 'var(--muted)' }}
        >
          <Clipboard className="size-4" />
        </button>
      </div>

      {open && (
        <div className="glass-inner mt-2 space-y-2 rounded-2xl p-3">
          {contacts.length === 0 ? (
            <p className="text-xs" style={{ color: 'var(--muted)' }}>
              No saved contacts yet. Enter an address above, then save it here with a name. Contacts stay in this browser only.
            </p>
          ) : (
            <ul className="max-h-48 space-y-1 overflow-y-auto">
              {contacts.map((c) => (
                <li key={c.id} className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      onChange(c.address)
                      setOpen(false)
                    }}
                    className="flex min-h-10 min-w-0 flex-1 items-center justify-between gap-3 rounded-lg px-2 text-left transition-colors duration-150 hover:bg-[var(--w-10)]"
                  >
                    <span className="truncate text-sm font-medium">{c.name}</span>
                    <span className="mono shrink-0 text-xs" style={{ color: 'var(--muted)' }}>
                      {shortAddress(c.address)}
                    </span>
                  </button>
                  <button type="button" onClick={() => remove(c.id)} aria-label={`Remove ${c.name}`} className="flex size-9 shrink-0 items-center justify-center rounded-lg" style={{ color: 'var(--subtle)' }}>
                    <Trash2 className="size-4" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          )}
          {canSave && (
            <div className="flex flex-wrap items-center gap-2 border-t pt-2" style={{ borderColor: 'var(--border)' }}>
              <input
                value={name}
                onChange={(e) => {
                  setName(e.target.value.slice(0, MAX_NAME))
                  setError(null)
                }}
                placeholder="Name this address"
                aria-label="Contact name"
                className="glass-inner min-h-10 min-w-0 flex-1 rounded-lg bg-transparent px-3 text-sm outline-none placeholder:text-[var(--subtle)]"
              />
              <button type="button" onClick={save} className="cta min-h-10 px-4 text-sm font-semibold">
                Save contact
              </button>
            </div>
          )}
          {error && (
            <p className="text-xs" style={{ color: 'var(--danger)' }} role="alert">
              {error}
            </p>
          )}
        </div>
      )}
    </div>
  )
}
