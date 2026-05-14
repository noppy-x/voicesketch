export function LogoMark({ className = 'h-7 w-7 shrink-0' }) {
  return (
    <svg
      className={className}
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden
    >
      <circle cx="16" cy="16" r="14" stroke="#378add" strokeWidth="1.2" />
      <line x1="16" y1="4" x2="16" y2="28" stroke="#378add" strokeWidth="1" />
      <line x1="4" y1="16" x2="28" y2="16" stroke="#378add" strokeWidth="1" />
      <circle cx="16" cy="16" r="3" fill="#378add" />
    </svg>
  )
}
