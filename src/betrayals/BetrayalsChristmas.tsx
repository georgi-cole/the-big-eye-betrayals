import { useId } from 'react'
import './betrayalsChristmas.css'

const assets = import.meta.env.BASE_URL + 'assets/betrayals/christmas/'

export function BetrayalsChristmasHat() {
  return (
    <img className="betrayals-christmas-hat" src={assets + 'hat.webp'} alt="" aria-hidden="true" />
  )
}

export function BetrayalsChristmasCandle({ extinguishing }: { extinguishing: boolean }) {
  const glowId = useId()
  return (
    <svg
      className="betrayals-christmas-candle"
      viewBox="0 0 390 844"
      aria-hidden="true"
      data-extinguishing={extinguishing ? '' : undefined}
    >
      <defs>
        <radialGradient id={glowId}>
          <stop stopColor="#ffae63" stopOpacity=".24" />
          <stop offset=".68" stopColor="#d77425" stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle
        className="betrayals-christmas-candle__glow"
        cx="191"
        cy="389"
        r="39"
        fill={`url(#${glowId})`}
      />
      <g transform="translate(164 425)">
        <image
          className="betrayals-christmas-candle__wax"
          href={assets + 'wax.webp'}
          width="60"
          height="45"
          preserveAspectRatio="none"
        />
      </g>
      <image
        className="betrayals-christmas-candle__holder"
        href={assets + 'candle.webp'}
        x="176.55"
        y="389.5"
        width="34"
        height="44.5"
      />
      <image
        className="betrayals-christmas-candle__flame"
        href={assets + 'flame.webp'}
        x="185.8"
        y="380.6"
        width="10"
        height="10"
      />
      <image
        className="betrayals-christmas-candle__wind"
        href={assets + 'wind.webp'}
        x="149"
        y="378.5"
        width="61"
        height="21.5"
      />
      <image
        className="betrayals-christmas-candle__smoke"
        href={assets + 'smoke.webp'}
        x="187.6"
        y="357.4"
        width="29.5"
        height="32.5"
      />
    </svg>
  )
}
