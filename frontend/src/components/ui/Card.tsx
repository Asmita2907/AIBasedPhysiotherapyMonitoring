import { type HTMLAttributes, forwardRef } from 'react'

export interface CardProps extends HTMLAttributes<HTMLDivElement> {
  variant?: 'default' | 'bordered' | 'elevated' | 'mint'
}

const Card = forwardRef<HTMLDivElement, CardProps>(
  ({ variant = 'default', className = '', children, ...props }, ref) => {
    const baseStyles = 'rounded-xl transition-all duration-150'

    const variants = {
      default: 'bg-white border border-[#DFE8E2] shadow-[0_1px_3px_rgba(23,43,38,0.05)]',
      bordered: 'bg-white border border-[#DFE8E2]',
      elevated: 'bg-white border border-[#DFE8E2] shadow-[0_4px_16px_rgba(23,43,38,0.08)]',
      mint: 'bg-[#F2F8F5] border border-[#DFE8E2]',
    }

    return (
      <div
        ref={ref}
        className={`${baseStyles} ${variants[variant]} ${className}`}
        {...props}
      >
        {children}
      </div>
    )
  }
)

Card.displayName = 'Card'

export default Card
