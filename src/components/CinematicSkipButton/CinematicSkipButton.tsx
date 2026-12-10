import { forwardRef } from 'react'
import './CinematicSkipButton.css'

interface CinematicSkipButtonProps {
  ariaLabel: string
  onClick: () => void
  label?: string
  indicator?: 'close' | 'forward'
  className?: string
  disabled?: boolean
}

const CinematicSkipButton = forwardRef<HTMLButtonElement, CinematicSkipButtonProps>(
  function CinematicSkipButton(
    { ariaLabel, onClick, label = 'Skip', indicator = 'close', className, disabled },
    ref
  ) {
    return (
      <button
        ref={ref}
        className={className ? `cinematic-skip-button ${className}` : 'cinematic-skip-button'}
        type="button"
        disabled={disabled}
        onClick={onClick}
        aria-label={ariaLabel}
      >
        {label} <span aria-hidden="true">{indicator === 'forward' ? '→' : '×'}</span>
      </button>
    )
  }
)

export default CinematicSkipButton
