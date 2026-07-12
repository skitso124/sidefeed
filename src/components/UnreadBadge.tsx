import React from 'react'

export default function UnreadBadge({ count, className = '' }: { count: number; className?: string }) {
  if (count <= 0) return null
  const label = count > 99 ? '99+' : String(count)
  return (
    <span className={`inline-flex min-w-[1.35rem] items-center justify-center rounded-full bg-red-500 px-1.5 py-0.5 text-[11px] font-semibold text-white ${className}`}>
      {label}
    </span>
  )
}
