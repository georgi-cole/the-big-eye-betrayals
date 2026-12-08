import type { ComponentPropsWithoutRef } from 'react'
import CinematicSkipButton from '../components/CinematicSkipButton/CinematicSkipButton'
import './betrayalsSkipButton.css'

export default function BetrayalsCinematicSkipButton(
  props: Omit<ComponentPropsWithoutRef<typeof CinematicSkipButton>, 'className'>
) {
  return <CinematicSkipButton {...props} className="betrayals-skip-button" />
}
