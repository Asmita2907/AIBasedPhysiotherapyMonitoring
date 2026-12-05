import { type ReactNode } from 'react'

export interface EmptyStateProps {
  icon?: ReactNode
  title: string
  description?: string
  action?: ReactNode
  className?: string
}

export default function EmptyState({
  icon,
  title,
  description,
  action,
  className = '',
}: EmptyStateProps) {
  return (
    <div className={`flex flex-col items-center justify-center p-8 sm:p-12 text-center rounded-xl bg-white border border-[#DFE8E2] ${className}`}>
      {icon && (
        <div className="w-14 h-14 rounded-full bg-[#F2F8F5] text-[#176B52] flex items-center justify-center mb-4 shrink-0 shadow-sm">
          {icon}
        </div>
      )}
      <h3 className="text-base sm:text-lg font-bold text-[#172B26] mb-1.5">{title}</h3>
      {description && (
        <p className="text-sm text-[#64756E] max-w-md mb-6 leading-relaxed">
          {description}
        </p>
      )}
      {action && <div className="mt-1">{action}</div>}
    </div>
  )
}
