import { LogoMark } from './LogoMark'

export function SketchCanvas({
  imageUrl,
  iteration,
  captureRef,
  sessionDateLabel,
}) {
  return (
    <div className="flex min-h-0 w-full min-w-0 flex-1 flex-col items-center justify-center gap-3 bg-[#0e0e0d]">
      <div
        ref={captureRef}
        className="relative flex min-h-0 w-full min-w-0 flex-1 flex-col items-center justify-center"
      >
        {imageUrl ? (
          <img
            key={imageUrl}
            src={imageUrl}
            alt="Composite sketch"
            crossOrigin="anonymous"
            className="vs-sketch-fade block h-full w-full max-w-none object-contain object-center"
          />
        ) : (
          <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-5 text-center">
            <LogoMark className="h-14 w-14 shrink-0 opacity-90" />
            <p className="text-[11px] font-bold uppercase tracking-[0.35em] text-[#555553]">
              AWAITING DESCRIPTION
            </p>
          </div>
        )}
      </div>

      <div className="flex shrink-0 flex-col items-center gap-1 text-center">
        <p className="text-[10px] font-bold uppercase tracking-[0.28em] text-[#378add]">
          iteration {iteration}
        </p>
        <p className="text-[9px] font-bold uppercase tracking-[0.2em] text-[#555553]">
          {sessionDateLabel}
        </p>
      </div>
    </div>
  )
}
