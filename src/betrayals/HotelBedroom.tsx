import {
  hotelBedroomWeather,
  hotelCurtainPath,
  hotelCurtainSides,
  type NightRoom,
} from './hotelBedroomArt'
import type { CastleWeather } from './presentation'
import { WeatherAtmosphere } from './WeatherAtmosphere'
import './HotelBedroom.css'

export function HotelBedroom({
  src,
  nightRoom,
  weather = 'clear',
  reducedMotion,
  resolveAsset = (path) => import.meta.env.BASE_URL + path,
  onError,
}: {
  src: string
  nightRoom?: NightRoom
  weather?: CastleWeather
  reducedMotion: boolean
  resolveAsset?: (path: string) => string
  onError?: () => void
}) {
  const sky = nightRoom?.sky ?? 'full'
  const outside = hotelBedroomWeather(nightRoom, weather)
  return (
    <div
      className="betrayals-hotel__bedroom"
      data-sky={sky}
      data-weather={outside}
      data-angle={nightRoom?.angle}
      data-motion={reducedMotion ? 'off' : 'on'}
      aria-hidden="true"
    >
      <img
        className="betrayals-cine__backdrop betrayals-hotel__bedroom-plate"
        src={src}
        alt=""
        draggable={false}
        onError={onError}
      />
      <div className="betrayals-hotel__window">
        <WeatherAtmosphere weather={outside} reducedMotion={reducedMotion} strength={1.45} />
      </div>
      <div className="betrayals-hotel__room-light" />
      {hotelCurtainSides(nightRoom?.angle).map((side) => (
        <img
          key={side}
          className="betrayals-hotel__curtain"
          data-curtain-side={side}
          src={resolveAsset(hotelCurtainPath(side, reducedMotion, outside))}
          alt=""
          draggable={false}
        />
      ))}
      <div className="betrayals-hotel__room-shadow" />
    </div>
  )
}
