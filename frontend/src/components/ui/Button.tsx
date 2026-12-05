import { type ButtonHTMLAttributes, forwardRef, type ReactNode } from 'react'
import { Loader2 } from 'lucide-react'

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'outline' | 'ghost' | 'destructive'
  size?: 'sm' | 'md' | 'lg'
  fullWidth?: boolean
  loading?: boolean
  leftIcon?: ReactNode
  rightIcon?: ReactNode
}

const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      variant = 'primary',
      size = 'md',
      fullWidth = false,
      loading = false,
      disabled = false,
      leftIcon,
      rightIcon,
      className = '',
      children,
      ...props
    },
    ref
  ) => {
    const baseStyles =
      'inline-flex items-center justify-center font-medium transition-all duration-150 rounded-lg select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 disabled:opacity-55 disabled:cursor-not-allowed disabled:pointer-events-none'

    const variants = {
      // Primary: Forest green with white text
      primary:
        'bg-[#176B52] text-white hover:bg-[#125541] active:bg-[#0E4132] focus-visible:ring-[#176B52] shadow-sm hover:shadow',
      // Secondary: Light mint or neutral background with dark green text
      secondary:
        'bg-[#F2F8F5] text-[#176B52] border border-[#DFE8E2] hover:bg-[#E1EFEA] hover:border-[#C3DFD5] active:bg-[#C3DFD5] focus-visible:ring-[#176B52]',
      // Outline: White or transparent background with a green border
      outline:
        'bg-white border-2 border-[#176B52] text-[#176B52] hover:bg-[#F2F8F5] active:bg-[#E1EFEA] focus-visible:ring-[#176B52]',
      // Ghost: Minimal styling for low-priority actions
      ghost:
        'bg-transparent text-[#172B26] hover:bg-[#F2F8F5] hover:text-[#176B52] active:bg-[#E1EFEA] focus-visible:ring-[#176B52]',
      // Destructive: Red, reserved for deletion or irreversible actions
      destructive:
        'bg-[#C44545] text-white hover:bg-[#AA3838] active:bg-[#8F2E2E] focus-visible:ring-[#C44545] shadow-sm',
    }

    const sizes = {
      sm: 'h-8 px-3 text-xs gap-1.5',
      md: 'h-10 px-4 text-sm gap-2',
      lg: 'h-12 px-6 text-base gap-2.5',
    }

    const widthClass = fullWidth ? 'w-full' : ''

    return (
      <button
        ref={ref}
        disabled={disabled || loading}
        className={`${baseStyles} ${variants[variant]} ${sizes[size]} ${widthClass} ${className}`}
        {...props}
      >
        {loading ? (
          <>
            <Loader2 className="w-4 h-4 animate-spin text-current" />
            <span>{children}</span>
          </>
        ) : (
          <>
            {leftIcon && <span className="inline-flex shrink-0">{leftIcon}</span>}
            <span>{children}</span>
            {rightIcon && <span className="inline-flex shrink-0">{rightIcon}</span>}
          </>
        )}
      </button>
    )
  }
)

Button.displayName = 'Button'

export default Button
