import { useState } from 'react'
import { LogoMark } from './LogoMark'

const initial = {
  caseNumber: '2026-RDU-1842',
  officerName: 'Det. Maria Chen',
  witnessName: 'Jordan Ellis',
}

export function StartScreen({ onBegin }) {
  const [caseNumber, setCaseNumber] = useState(initial.caseNumber)
  const [officerName, setOfficerName] = useState(initial.officerName)
  const [witnessName, setWitnessName] = useState(initial.witnessName)

  const submit = (e) => {
    e.preventDefault()
    const cn = caseNumber.trim()
    const on = officerName.trim()
    const wn = witnessName.trim()
    if (!cn || !on || !wn) return
    onBegin({ caseNumber: cn, officerName: on, witnessName: wn })
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col items-center justify-center px-4 py-12">
      <div className="mb-10 flex items-center gap-3">
        <LogoMark className="h-7 w-7 shrink-0" />
        <div>
          <h1 className="vs-header-title text-xl font-bold tracking-[0.2em] text-[#f4f1e8]">
            VOICESKETCH
          </h1>
          <p className="mt-1 max-w-md text-xs text-[#a8a49a]">
            Voice-driven composite sketch session. Enter case metadata, then
            begin recording witness descriptions on the next screen.
          </p>
        </div>
      </div>

      <form
        onSubmit={submit}
        className="w-full max-w-md border border-[#2a2a28] bg-[#161615] p-6 shadow-lg"
      >
        <div className="space-y-4">
          <label className="block text-[11px] uppercase tracking-wider text-[#378add]">
            Case number
            <input
              value={caseNumber}
              onChange={(e) => setCaseNumber(e.target.value)}
              className="mt-1 w-full border border-[#2f2f2c] bg-[#0e0e0d] px-3 py-2 text-sm text-[#f4f1e8] outline-none focus:border-[#378add]"
              autoComplete="off"
            />
          </label>
          <label className="block text-[11px] uppercase tracking-wider text-[#378add]">
            Officer name
            <input
              value={officerName}
              onChange={(e) => setOfficerName(e.target.value)}
              className="mt-1 w-full border border-[#2f2f2c] bg-[#0e0e0d] px-3 py-2 text-sm text-[#f4f1e8] outline-none focus:border-[#378add]"
              autoComplete="name"
            />
          </label>
          <label className="block text-[11px] uppercase tracking-wider text-[#378add]">
            Witness name
            <input
              value={witnessName}
              onChange={(e) => setWitnessName(e.target.value)}
              className="mt-1 w-full border border-[#2f2f2c] bg-[#0e0e0d] px-3 py-2 text-sm text-[#f4f1e8] outline-none focus:border-[#378add]"
              autoComplete="name"
            />
          </label>
        </div>
        <button
          type="submit"
          className="mt-8 w-full border border-[#378add] bg-[#378add] py-3 text-xs font-bold uppercase tracking-[0.18em] text-[#0e0e0d] hover:bg-[#4a9ae8]"
        >
          Open session
        </button>
      </form>
    </div>
  )
}
