import { type ReactNode } from 'react'

export interface BadgeProps {
  variant?: 'success' | 'warning' | 'error' | 'info' | 'neutral' | 'mint'
  size?: 'sm' | 'md'
  icon?: ReactNode
  children: ReactNode
  className?: string
}

export default function Badge({
  variant = 'neutral',
  size = 'md',
  icon,
  children,
  className = '',
}: BadgeProps) {
  const variants = {
    success: 'bg-[#EAF5EE] text-[#23845D] border border-[#23845D]/20',
    warning: 'bg-[#FEF7ED] text-[#B7791F] border border-[#B7791F]/25',
    error: 'bg-[#FDF2F2] text-[#C44545] border border-[#C44545]/20',
    info: 'bg-[#EFF6FC] text-[#3675B5] border border-[#3675B5]/20',
    neutral: 'bg-[#F4F7F5] text-[#64756E] border border-[#DFE8E2]',
    mint: 'bg-[#F2F8F5] text-[#176B52] border border-[#C3DFD5]',
  }

  const sizes = {
    sm: 'px-2 py-0.5 text-xs',
    md: 'px-2.5 py-1 text-xs font-semibold',
  }

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full font-medium ${variants[variant]} ${sizes[size]} ${className}`}
    >
      {icon && <span className="inline-flex shrink-0">{icon}</span>}
      <span>{children}</span>
    </span>
  )
}
