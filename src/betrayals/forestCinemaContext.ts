import { createContext, useContext } from 'react'

export const ForestCinemaContext = createContext(false)

export function useForestCinema() {
  return useContext(ForestCinemaContext)
}
