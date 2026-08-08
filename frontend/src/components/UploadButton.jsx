/**
 * Sending a document, from wherever the client happens to be.
 *
 * This sits in the sidebar rather than on a screen, because "I have a form to
 * send" is not a thought that arrives while you're already on the right page.
 * It arrives when the envelope lands on the mat.
 *
 * No file is stored. The picker gives us the name and size, and the row that
 * appears is real from then on — it shows in the shared list and the firm sees
 * it arrive. The dialog says so plainly rather than implying otherwise.
 */
import { useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { get, post } from '../api/client'
import { useAuth } from '../state/AuthContext'
import { Modal, useToast } from './ui'
import { Icon } from './icons'

export default function UploadButton({ onDone }) {
  const { can } = useAuth()
  const toast = useToast()
  const nav = useNavigate()
  const fileRef = useRef(null)
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [picked, setPicked] = useState(null)
  const [returnId, setReturnId] = useState(null)
  const [returns, setReturns] = useState([])

  if (!can('upload_documents')) return null

  const start = async () => {
    setOpen(true)
    setPicked(null)
    try {
      const res = await get('/returns?page_size=20')
      const rows = res.items || []
      setReturns(rows)
      setReturnId(rows[0]?.id ?? null)
    } catch {
      setReturns([])
    }
  }

  const choose = (e) => {
    const f = e.target.files?.[0]
    e.target.value = ''
    if (f) setPicked({ name: f.name, size_kb: Math.max(1, Math.round(f.size / 1024)) })
  }

  const send = async () => {
    if (!picked || !returnId) return
    setBusy(true)
    try {
      const doc = await post('/documents', {
        return_id: returnId,
        name: picked.name,
        size_kb: picked.size_kb,
      })
      toast(`${doc.name} sent. We'll read it and let you know if anything's unclear.`)
      setOpen(false)
      setPicked(null)
      onDone?.()
      nav(`/returns/${returnId}/messages?filter=documents`)
      // The list may already be on screen, in which case the route doesn't
      // change and nothing would refetch. Tell it directly.
      window.dispatchEvent(new CustomEvent('taxflow:documents-changed'))
    } catch (e) {
      toast(e.message, 'err')
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <button className="nav-item nav-action" onClick={start}>
        <Icon name="upload" size={17} />
        <span className="grow">Send a document</span>
      </button>

      {open && (
        <Modal title="Send us a document" onClose={() => setOpen(false)}>
          <div className="stack gap-4">
            {returns.length > 1 && (
              <label className="stack gap-2">
                <span className="small strong">Which return is it for?</span>
                <select
                  className="select"
                  value={returnId ?? ''}
                  onChange={(e) => setReturnId(Number(e.target.value))}
                >
                  {returns.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.client.name} · {r.tax_year}
                    </option>
                  ))}
                </select>
              </label>
            )}

            <input ref={fileRef} type="file" hidden onChange={choose} />

            {picked ? (
              <div className="banner">
                <Icon name="document" size={16} />
                <div className="grow">
                  <div className="small strong">{picked.name}</div>
                  <div className="tiny faint">{(picked.size_kb / 1024).toFixed(2)} MB</div>
                </div>
                <button className="btn sm" onClick={() => fileRef.current?.click()}>Change</button>
              </div>
            ) : (
              <button className="dropzone" onClick={() => fileRef.current?.click()}>
                <Icon name="upload" size={22} className="faint" />
                <span className="small strong">Choose a file</span>
                <span className="tiny faint">
                  A W-2, a 1099, or anything else we've asked for. A photo is fine.
                </span>
              </button>
            )}

            <p className="tiny faint">
              This is a prototype — the file itself isn't stored. Everything after
              this point behaves as it would with the real thing.
            </p>

            <div className="row gap-2">
              <button className="btn primary" onClick={send} disabled={busy || !picked}>
                {busy ? 'Sending…' : 'Send it'}
              </button>
              <button className="btn ghost" onClick={() => setOpen(false)}>Cancel</button>
            </div>
          </div>
        </Modal>
      )}
    </>
  )
}
