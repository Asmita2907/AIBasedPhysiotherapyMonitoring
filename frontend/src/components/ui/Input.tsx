import { type InputHTMLAttributes, forwardRef, useState } from 'react'
import { Eye, EyeOff } from 'lucide-react'

export interface InputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> {
  label?: string
  error?: string
  helperText?: string
  multiline?: boolean
  rows?: number
  inputType?: 'text' | 'email' | 'password' | 'number' | 'tel'
  required?: boolean
  leftIcon?: React.ReactNode
}

const Input = forwardRef<HTMLInputElement, InputProps>(
  (
    {
      label,
      error,
      helperText,
      className = '',
      id,
      multiline = false,
      rows = 4,
      inputType = 'text',
      required = false,
      leftIcon,
      disabled,
      ...props
    },
    ref
  ) => {
    const inputId = id || `input-${Math.random().toString(36).substring(2, 9)}`
    const [showPassword, setShowPassword] = useState(false)

    const isPassword = inputType === 'password'
    const computedType = isPassword ? (showPassword ? 'text' : 'password') : inputType

    return (
      <div className="flex flex-col gap-1.5 w-full">
        {label && (
          <label htmlFor={inputId} className="text-sm font-semibold text-[#172B26] flex items-center gap-1">
            <span>{label}</span>
            {required && <span className="text-[#C44545] font-bold" title="Required">*</span>}
          </label>
        )}

        <div className="relative flex items-center w-full">
          {leftIcon && (
            <div className="absolute left-3 text-[#64756E] pointer-events-none flex items-center">
              {leftIcon}
            </div>
          )}

          {multiline ? (
            <textarea
              id={inputId}
              rows={rows}
              disabled={disabled}
              className={`w-full px-3.5 py-2.5 text-sm bg-white text-[#172B26] placeholder-[#64756E]/60 border rounded-lg transition-all duration-150 focus:outline-none focus:border-[#176B52] focus:ring-2 focus:ring-[#176B52]/20 disabled:bg-[#F2F8F5] disabled:text-[#64756E] disabled:cursor-not-allowed resize-y ${
                error ? 'border-[#C44545] focus:border-[#C44545] focus:ring-[#C44545]/20' : 'border-[#DFE8E2]'
              } ${className}`}
              {...(props as unknown as React.TextareaHTMLAttributes<HTMLTextAreaElement>)}
            />
          ) : (
            <input
              ref={ref}
              id={inputId}
              type={computedType}
              disabled={disabled}
              required={required}
              className={`w-full ${leftIcon ? 'pl-9' : 'px-3.5'} ${isPassword ? 'pr-10' : 'px-3.5'} py-2.5 text-sm bg-white text-[#172B26] placeholder-[#64756E]/60 border rounded-lg transition-all duration-150 focus:outline-none focus:border-[#176B52] focus:ring-2 focus:ring-[#176B52]/20 disabled:bg-[#F2F8F5] disabled:text-[#64756E] disabled:cursor-not-allowed ${
                error ? 'border-[#C44545] focus:border-[#C44545] focus:ring-[#C44545]/20' : 'border-[#DFE8E2]'
              } ${className}`}
              {...props}
            />
          )}

          {isPassword && !multiline && (
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              className="absolute right-2.5 p-1.5 text-[#64756E] hover:text-[#172B26] rounded-md transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#176B52]"
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              tabIndex={-1}
            >
              {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          )}
        </div>

        {error && (
          <p className="text-xs font-medium text-[#C44545] flex items-center gap-1 mt-0.5" role="alert">
            {error}
          </p>
        )}

        {helperText && !error && (
          <p className="text-xs text-[#64756E] mt-0.5">
            {helperText}
          </p>
        )}
      </div>
    )
  }
)

Input.displayName = 'Input'

export default Input
