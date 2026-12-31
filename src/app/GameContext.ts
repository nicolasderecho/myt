import { createContext } from 'react'
import type { GameId } from '../shared/cards'

/**
 * Which game this room plays, for the art of the cards. A context instead of a prop: cards are drawn
 * deep inside every pile and dialog, and none of the components in between care.
 */
export const GameContext = createContext<GameId>('base')
