export function TranscriptPanel({ entries, highlightEntryId }) {
  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col bg-[#0e0e0d]">
      <div className="shrink-0 px-4 pb-2 pt-4">
        <h2 className="text-[10px] font-bold uppercase tracking-[0.28em] text-[#378add]">
          Session transcript
        </h2>
      </div>
      <div className="min-h-0 flex-1 space-y-0 overflow-y-auto px-2 pb-3 pt-1">
        {entries.length === 0 ? (
          <p className="px-2 text-[10px] uppercase leading-relaxed tracking-wide text-[#555553]">
            Transcript lines appear as the witness speaks. Use the microphone
            to begin capture.
          </p>
        ) : (
          entries.map((e) => {
            const active = e.id === highlightEntryId
            return (
              <div
                key={e.id}
                className={`border-l-2 py-2.5 pl-3 pr-2 ${
                  active
                    ? 'border-[#378add] bg-[rgba(55,138,221,0.06)]'
                    : e.role === 'system'
                      ? 'border-transparent'
                      : 'border-transparent hover:bg-white/[0.02]'
                }`}
              >
                <div className="text-[9px] font-bold uppercase tracking-wider text-[#555553]">
                  {e.timeLabel}
                </div>
                <p
                  className={`mt-1 whitespace-pre-wrap text-[11px] leading-snug ${
                    e.role === 'system'
                      ? 'text-[#888780]'
                      : 'text-[#e8e6e0]'
                  }`}
                >
                  {e.text}
                </p>
              </div>
            )
          })
        )}
      </div>
    </div>
  )
}
