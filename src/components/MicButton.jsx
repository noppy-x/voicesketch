export function MicButton({ isOn, phase, onPress }) {
  const listening = isOn && phase === 'listening'
  const generating = isOn && phase === 'generating'

  const handleClick = () => {
    if (generating) return
    console.log('mic clicked')
    onPress?.()
  }

  const label = generating
    ? 'GENERATING...'
    : listening
      ? 'LISTENING...'
      : 'START LISTENING'

  return (
    <div className="shrink-0 bg-[#0e0e0d] px-4 pb-8 pt-5">
      <div className="flex flex-col items-center gap-4">
        <div className="relative flex w-full max-w-[280px] items-center justify-center py-1">
          {listening && (
            <span
              className="vs-pulse-ring-light pointer-events-none absolute inline-flex min-h-[3.25rem] min-w-[200px] rounded-full border-2 border-white/35"
              aria-hidden
            />
          )}
          <button
            type="button"
            onClick={handleClick}
            className={`relative z-10 w-full min-w-[200px] max-w-[280px] rounded-full border-2 px-8 py-3.5 text-center text-[11px] font-bold uppercase tracking-[0.18em] transition-colors ${
              generating ? 'pointer-events-none cursor-wait' : ''
            } ${
              listening
                ? 'border-[#378add] bg-[#378add] text-white shadow-none'
                : generating
                  ? 'border-[#ef9f27] bg-[#ef9f27] text-[#0e0e0d]'
                  : 'border-[#378add] bg-[#161615] text-[#e8e6e0] hover:bg-[#1a1f26]'
            }`}
            aria-pressed={listening}
          >
            {label}
          </button>
        </div>

        <p className="max-w-[16rem] text-center text-[9px] tracking-wide text-[#555553]">
          or say &apos;end session&apos; or &apos;stop session&apos; to stop
        </p>
      </div>
    </div>
  )
}
