/**
 * The game screen. A *presentational* component: it receives the player's
 * view and a `send` function, and owns only UI state (selection, open menus).
 * That makes it easy to test without any network.
 */
import { DragDropProvider, type DragEndEvent } from '@dnd-kit/react'
import { useRef, useState, type MouseEvent } from 'react'
import { CARD_LABELS, canBeInstant, howToUse, isObject, lifeGemsOf } from '../shared/cards'
import type { ChatMessage } from '../shared/chat'
import type { CardId, PlayerId } from '../shared/game'
import type { LogEntry } from '../shared/log'
import type { ClientAction } from '../shared/protocol'
import { ROTATION_STEP, toNextRightAngle } from '../shared/rotation'
import { playPosition } from '../shared/seats'
import { GEMS_PER_BARRIER, GEMS_PER_BEER, ORBS_PER_GEM, hasTokens, tokensOf } from '../shared/tokens'
import { canPass } from '../shared/turns'
import { RING_LABELS, type RingKind } from '../shared/rings'
import { mySeat, type PlayerView, type TableCardView } from '../shared/view'
import { AllRingsDialog } from './AllRingsDialog'
import { activitiesOf } from './activity'
import { Chat } from './Chat'
import { ConfirmDialog, type Question } from './ConfirmDialog'
import { CounterStepper } from './Counter'
import { dropAction, plugins, pointerSensors, readDrop } from './dnd'
import { EnergyDialog } from './EnergyDialog'
import { GameOverDialog } from './GameOverDialog'
import { Hand } from './Hand'
import { HelpDialog } from './HelpDialog'
import { LifeGemStepper } from './LifeGems'
import { MoveNotices } from './MoveNotices'
import { NameDialog } from './NameDialog'
import { OptionsDialog } from './OptionsDialog'
import { PeekCountDialog, PeekDialog } from './PeekDialog'
import { Pile } from './Pile'
import { PileMenu, type MenuItem } from './PileMenu'
import { PlayerCorners } from './PlayerCorners'
import { RingsDialog } from './Rings'
import { SearchDialog } from './SearchDialog'
import { ShareDialog } from './ShareDialog'
import { ShuffleAnimation } from './ShuffleAnimation'
import { ShowHandDialog } from './ShowHandDialog'
import { ShownCardsDialog } from './ShownCardsDialog'
import { SwapTokensDialog } from './SwapTokensDialog'
import { Table } from './Table'
import { TokenSupply } from './Tokens'
import { TurnDialog } from './TurnDialog'
import { TurnIcon } from './TurnIcon'
import { UndoButton } from './UndoButton'
import { useBackground } from './useBackground'
import { useCardFlights } from './useCardFlights'
import { useCardKeys } from './useCardKeys'
import { useCardZoom } from './useCardZoom'
import { useCloseRequest } from './useCloseRequest'
import { usePlayersRow } from './usePlayersRow'
import type { ChatResult } from './useRoom'
import { useTouchZoom } from './useTouchZoom'
import { TouchZoomPreview, ZoomPreview } from './ZoomPreview'

type Selection = { zone: 'hand' | 'table'; id: CardId } | null
type PileId = 'deck' | 'discard'
type MenuId = PileId | 'tokens' | 'card' | 'game'
type Menu = { of: MenuId; x: number; y: number; trigger: HTMLElement } | null
/** What I have been asked to confirm. */
type Asking =
  | { about: 'leave' | 'reset' | 'beer' }
  | { about: 'removePlayer'; playerId: PlayerId }
  | { about: 'swapRing' | 'discardRing'; ring: RingKind }

const GATHER_WARNING = 'Se juntan y se barajan todas las cartas: la partida actual se pierde.'

interface Props {
  view: PlayerView
  send: (action: ClientAction) => void
  /** Give up my seat and go to the lobby. */
  onLeave: () => void
  onRename: (name: string) => void
  /** Apart from the view, because it isn't part of the game. Without it, no button. */
  chat?: { messages: readonly ChatMessage[]; log: readonly LogEntry[]; send: (text: string) => ChatResult }
}

export function GameTable({ view, send, onLeave, onRename, chat }: Props) {
  const [selected, setSelected] = useState<Selection>(null)
  const [searchingDiscard, setSearchingDiscard] = useState(false)
  const [choosingPeek, setChoosingPeek] = useState(false)
  const [choosingShow, setChoosingShow] = useState(false)
  const [choosingEnergy, setChoosingEnergy] = useState(false)
  const [renaming, setRenaming] = useState(false)
  const [starting, setStarting] = useState(false)
  const [assigningTurn, setAssigningTurn] = useState(false)
  /** The action I have to confirm. */
  const [asking, setAsking] = useState<Asking | null>(null)
  const [choosingOptions, setChoosingOptions] = useState(false)
  const [sharing, setSharing] = useState(false)
  const [helping, setHelping] = useState(false)
  const [chatting, setChatting] = useState(false)
  const [swapping, setSwapping] = useState(false)
  const [showingRings, setShowingRings] = useState(false)
  /** Whose rings I am reading. */
  const [ringsOf, setRingsOf] = useState<PlayerId | null>(null)
  const ringsOwner = view.players.find((p) => p.id === ringsOf && p.rings?.length)
  // They left, or the game was reset. Forget them, or the dialog would open by itself with their next rings.
  if (ringsOf && !ringsOwner) setRingsOf(null)
  /** The game whose end I have already seen. The first one has no number if it was started by hand. */
  const [seenEndOf, setSeenEndOf] = useState<number | null>(null)
  // It was undone, or another game started. Forget it, or nobody would be told if that same game is won again.
  if (!view.winner && seenEndOf !== null) setSeenEndOf(null)
  const [playersShown, togglePlayers] = usePlayersRow()
  const [background, setBackground] = useBackground()
  const [menu, setMenu] = useState<Menu>(null)
  const [dropped, setDropped] = useState<{ id: CardId; version: number } | null>(null)
  const [focusNext, setFocusNext] = useState<{ id?: CardId; x: number; y: number } | null>(null)
  const tableRef = useRef<HTMLElement>(null)
  const gameRef = useRef<HTMLDivElement>(null)
  const leavesMyHand = useCardFlights(view, gameRef)
  const { zoom, onPointerOver, onPointerLeave } = useCardZoom()
  const { touchZoom, closeTouchZoom } = useTouchZoom()

  // Which cards of my hand I turned face down. Only my screen needs to know: others
  // see just how many cards I hold, and the server learns the side when I play one.
  const [faceDownIds, setFaceDownIds] = useState<ReadonlySet<CardId>>(new Set())
  const stillInHand = [...faceDownIds].filter((id) => view.hand.some((c) => c.id === id))
  // Forget cards that left, or they would come back to my hand face down.
  if (stillInHand.length < faceDownIds.size) setFaceDownIds(new Set(stillInHand))

  const me = view.players.find((p) => p.id === view.me)
  // Forget it with the ring, or the dialog would open by itself with my next one.
  if (choosingEnergy && !me?.rings?.some((r) => r.kind === 'energia' && !r.used)) setChoosingEnergy(false)

  // Only for who was in that game, which is who got barriers: the others didn't lose.
  const winner = me?.barrierCount !== undefined && (view.gameNumber ?? 0) !== seenEndOf ? view.winner : undefined

  /** Something would be lost by starting another game. */
  const inProgress =
    !view.winner &&
    (view.table.length > 0 ||
      view.discard.length > 0 ||
      view.players.some((p) => p.handCount > 0 || p.barrierCount !== undefined || p.peekCount || hasTokens(p)))

  const canDrink = tokensOf(me).gem >= GEMS_PER_BEER && me?.barrierCount === 0 && !view.winner

  const question = asking && questionAbout(asking)
  // Forget it, or it would come back by itself if it made sense again.
  if (asking && !question) setAsking(null)

  // Drop the selection if the card left the zone we selected it in.
  const selectedCard = findSelected(view, selected)
  const sel = selectedCard ? selected : null

  /** Not if it is face down, also in my hand: first I have to turn it over. */
  const how = sel && selectedCard?.kind && !faceDownIds.has(sel.id) ? howToUse(selectedCard.kind, sel.zone, 'instant' in selectedCard) : null

  // The menu of a card goes with it, if someone else takes the card away.
  if (menu?.of === 'card' && !sel) setMenu(null)

  const toggle = (zone: NonNullable<Selection>['zone'], id: CardId) =>
    setSelected((s) => (s?.zone === zone && s.id === id ? null : { zone, id }))

  /** From the action bar, which is about to disappear: the focus goes back to its card. */
  function closeActions() {
    if (sel) gameRef.current?.querySelector<HTMLElement>(`[data-card-id="${sel.id}"]`)?.focus()
    setSelected(null)
  }

  /**
   * A click anywhere but on a card or the action bar deselects. No backdrop as in PileMenu:
   * it would swallow the click, and choosing another card would take two. The bar's own menu does
   * have one: a click there only goes back to the bar.
   */
  function deselectOutside(e: MouseEvent<HTMLElement>) {
    if (!(e.target as Element).closest('[data-card-id], .action-bar, .pile-menu, .pile-menu-backdrop')) setSelected(null)
  }

  /** What I would lose, or null if there is nothing. */
  function leaveLosses() {
    const n = view.hand.length
    const losses = []
    const cards = n === 1 ? 'tu carta' : `tus ${n} cartas`
    if (me?.barrierCount) losses.push(`${n > 0 ? `${cards} y ` : ''}tus barreras quedarán boca abajo en la mesa`)
    else if (n > 0) losses.push(`${cards} ${n === 1 ? 'quedará' : 'quedarán'} boca abajo en la mesa`)
    if (hasTokens(me)) losses.push('perderás tus orbes y gemas')
    if (me?.rings?.length) losses.push('perderás tus anillos')
    const text = losses.join(', ')
    return text ? text.charAt(0).toUpperCase() + text.slice(1) : null
  }

  function leave() {
    if (leaveLosses()) setAsking({ about: 'leave' })
    else onLeave()
  }

  /** Worked out on every render, since the game goes on meanwhile. Null if it makes no sense any more. */
  function questionAbout(asked: Asking): Question | null {
    switch (asked.about) {
      case 'leave': {
        const losses = leaveLosses()
        return {
          title: '¿Salir de la partida?',
          text: losses ? `${losses} y se liberará tu lugar.` : 'Se liberará tu lugar.',
          confirm: 'Salir',
          danger: true,
          onConfirm: onLeave,
        }
      }

      case 'reset':
        return {
          title: '¿Reiniciar la partida?',
          text: inProgress ? GATHER_WARNING : 'Se juntan y se barajan todas las cartas.',
          confirm: 'Reiniciar',
          danger: true,
          onConfirm: () => send({ type: 'reset' }),
        }

      case 'beer':
        if (!canDrink) return null
        return {
          title: '¿Tomar la cerveza?',
          text: 'Ganás la partida y se termina para todos.',
          confirm: 'Tomar cerveza',
          image: '/tokens/beer.svg',
          onConfirm: () => send({ type: 'drinkBeer' }),
        }

      case 'removePlayer': {
        const p = view.players.find((p) => p.id === asked.playerId)
        if (!p || p.connected) return null
        const count = p.handCount + (p.barrierCount ?? 0)
        const cards =
          count === 0
            ? 'Se'
            : `${count === 1 ? 'Su carta quedará' : `Sus ${count} cartas quedarán`} boca abajo en la mesa y se`
        const tokens = hasTokens(p) ? ' También perderá sus orbes y gemas.' : ''
        const rings = p.rings?.length ? ' También perderá sus anillos.' : ''
        return {
          title: `¿Sacar a ${p.name}?`,
          text: `${cards} liberará su lugar.${tokens}${rings}`,
          confirm: 'Sacar',
          danger: true,
          onConfirm: () => send({ type: 'removePlayer', playerId: p.id }),
        }
      }

      case 'swapRing':
      case 'discardRing': {
        const { ring } = asked
        if (!me?.rings?.some((r) => r.kind === ring)) return null
        const swap = asked.about === 'swapRing'
        return {
          title: swap ? '¿Cambiar el anillo?' : '¿Descartar el anillo?',
          text: `${RING_LABELS[ring]} vuelve con los que nadie tiene${swap ? ', y te toca otro al azar' : ''}.`,
          confirm: swap ? 'Cambiar' : 'Descartar',
          danger: true,
          onConfirm: () => send({ type: asked.about, ring }),
        }
      }
    }
  }

  function act(action: ClientAction) {
    if (sel?.zone === 'hand' && (action.type === 'play' || action.type === 'discard' || action.type === 'use')) leavesMyHand(sel.id)
    send(action)
    setSelected(null)
  }

  const flipOnTable = (cardId: CardId) => send({ type: 'flip', cardId })
  const flipInHand = (id: CardId) =>
    setFaceDownIds((ids) => {
      const next = new Set(ids)
      if (!next.delete(id)) next.add(id)
      return next
    })
  const rotateOnTable = (cardId: CardId, by: number) => send({ type: 'rotate', cardId, by })
  /** Only on the table: cards in a hand are always straight. */
  const rotateKey = (by: number) => (id: CardId) => {
    if (view.table.some((c) => c.id === id)) rotateOnTable(id, by)
  }
  const setHovered = useCardKeys({
    ids: [...view.table, ...view.hand].map((c) => c.id),
    selectedId: sel?.id,
    disabled:
      !!view.deckSearch ||
      !!view.peek ||
      !!view.shown ||
      searchingDiscard ||
      choosingPeek ||
      choosingShow ||
      choosingEnergy ||
      renaming ||
      helping ||
      swapping ||
      showingRings ||
      !!ringsOwner ||
      starting ||
      assigningTurn ||
      !!question ||
      sharing ||
      choosingOptions ||
      chatting ||
      !!winner,
    keys: {
      f: (id) => (view.hand.some((c) => c.id === id) ? flipInHand(id) : flipOnTable(id)),
      e: rotateKey(-ROTATION_STEP),
      r: rotateKey(ROTATION_STEP),
    },
    repeatable: ['e', 'r'], // not F: the card would flicker between its faces
  })

  // --- Searching a pile (right click → "Buscar") ---
  function closeMenu() {
    menu?.trigger.focus()
    setMenu(null)
  }

  function openMenu(e: MouseEvent<HTMLElement>, pile: PileId) {
    e.preventDefault() // no browser menu
    setSelected(null) // a right click isn't a "click" for deselectOutside
    setMenu({ of: pile, x: e.clientX, y: e.clientY, trigger: e.currentTarget })
  }

  /** From a ⋯ or ☰ button: below it, because a key press has no pointer position. */
  function openMenuBelow(e: MouseEvent<HTMLElement>, of: MenuId) {
    const { left, bottom } = e.currentTarget.getBoundingClientRect()
    setMenu({ of, x: left, y: bottom + 4, trigger: e.currentTarget })
  }

  function search(pile: PileId) {
    // The discard pile is public, so we already have its cards. The deck is
    // secret: ask the server, and the dialog opens when `deckSearch` arrives.
    if (pile === 'discard') setSearchingDiscard(true)
    else send({ type: 'searchDeck', open: true })
  }

  const drawOne = () => send({ type: 'draw', count: 1 })

  /** Always the same options, so that players find out what orbs and gems are for before they have them. */
  function tokenItems(): MenuItem[] {
    const { orb, gem } = tokensOf(me)
    return [
      {
        label: `Formar gema (${ORBS_PER_GEM} orbes)`,
        disabled: orb < ORBS_PER_GEM,
        onSelect: () => send({ type: 'formGem' }),
      },
      {
        label: `Romper barrera (${GEMS_PER_BARRIER} gemas)`,
        disabled: gem < GEMS_PER_BARRIER || !me?.barrierCount,
        onSelect: () => send({ type: 'breakBarrier' }),
      },
      {
        label: `Tomar cerveza (${GEMS_PER_BEER} gemas)`,
        disabled: !canDrink,
        onSelect: () => setAsking({ about: 'beer' }),
      },
      {
        label: 'Descartar 1 orbe',
        disabled: orb < 1,
        onSelect: () => send({ type: 'discardToken', token: 'orb' }),
      },
      {
        label: 'Descartar 1 gema',
        disabled: gem < 1,
        onSelect: () => send({ type: 'discardToken', token: 'gem' }),
      },
      ...(view.game === 'expansion'
        ? [
            {
              label: 'Intercambiar todo con…',
              disabled: view.players.length < 2 || !view.players.some(hasTokens),
              onSelect: () => setSwapping(true),
            },
          ]
        : []),
    ]
  }

  function cardItems(): MenuItem[] {
    if (!sel) return []
    const card = view.table.find((c) => c.id === sel.id)
    const turns = card ? turnsOf(card.rotation) : []
    return [
      ...turns.map(({ by, ...item }) => ({ ...item, repeatable: true, onSelect: () => rotateOnTable(sel.id, by) })),
      ...(how ? [{ label: 'Descartar', onSelect: () => act({ type: 'discard', cardId: sel.id }) }] : []),
      ...TO_DECK.map(({ label, position }) => ({
        label,
        onSelect: () => act({ type: 'returnToDeck', cardId: sel.id, position }),
      })),
    ]
  }

  /** For the whole game, not for one pile or card. */
  function gameItems(): MenuItem[] {
    return [
      {
        label: 'Iniciar partida',
        onSelect: () => setStarting(true),
      },
      { label: 'Asignar turno', disabled: !!view.winner, onSelect: () => setAssigningTurn(true) },
      ...(view.game === 'expansion' ? [{ label: 'Ver anillos', onSelect: () => setShowingRings(true) }] : []),
      { label: 'Compartir', onSelect: () => setSharing(true) },
      { label: 'Opciones', onSelect: () => setChoosingOptions(true) },
      { label: 'Editar nombre', onSelect: () => setRenaming(true) },
      { label: 'Ayuda', onSelect: () => setHelping(true) },
      {
        label: 'Reiniciar',
        danger: true,
        onSelect: () => setAsking({ about: 'reset' }),
      },
      { label: 'Salir', onSelect: leave },
    ]
  }

  function menuItems(pile: MenuId): MenuItem[] {
    if (pile === 'card') return cardItems()
    if (pile === 'tokens') return tokenItems()
    if (pile === 'game') return gameItems()
    const searchItem = { label: 'Buscar', onSelect: () => search(pile) }
    if (pile === 'discard') {
      if (view.discard.length === 0) return [searchItem]
      return [
        searchItem,
        { label: 'Barajar y mandar al mazo', onSelect: () => send({ type: 'recycleDiscard' }) },
      ]
    }
    return [
      { label: 'Robar', onSelect: drawOne },
      { label: 'Agregar barrera', onSelect: () => send({ type: 'addBarrier' }) },
      { label: 'Ver las primeras…', onSelect: () => setChoosingPeek(true) },
      searchItem,
      { label: 'Barajar', onSelect: () => send({ type: 'shuffle' }) },
    ]
  }

  const zoomPreview = (
    <>
      <ZoomPreview zoom={zoom} />
      {touchZoom && <TouchZoomPreview kind={touchZoom} onClose={closeTouchZoom} />}
    </>
  )

  const seat = mySeat(view)
  const playAt = playPosition(seat, view.table)

  /** dnd-kit reports a drop; see dnd.ts for what each drop means. */
  function onDragEnd(event: DragEndEvent) {
    if (!tableRef.current) return
    const handIds = view.hand.map((c) => c.id)
    const result = readDrop(event, tableRef.current.getBoundingClientRect(), handIds, seat)
    const action = result && dropAction(result.source, result.drop)
    if (!action) return
    if (action.type === 'move') {
      setDropped({ id: action.cardId, version: view.version })
    }
    if ('x' in action) {
      // It landed on the table: that card gets the focus. Until it can take it, nothing
      // has it. Otherwise it stays on the pile, where Enter would draw another card.
      if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
      setFocusNext({ id: 'cardId' in action ? action.cardId : undefined, x: action.x, y: action.y })
    }
    send(action)
  }

  // A card from the deck has no known id at first, so find it by where it was dropped.
  const toFocus =
    focusNext &&
    view.table.findLast((c) =>
      focusNext.id ? c.id === focusNext.id : c.x === focusNext.x && c.y === focusNext.y,
    )

  const discardTop = view.discard.at(-1)

  // --- Showing my hand to one player ---
  const showing = !!me?.showing
  const audience = view.players.filter((p) => p.id !== view.me && p.connected)
  const shown = view.shown?.[0] // one at a time, if several players show me cards
  const shownBy = view.players.find((p) => p.id === shown?.from)

  return (
    <DragDropProvider
      sensors={pointerSensors}
      plugins={plugins}
      onDragStart={() => setSelected(null)} // the action bar would cover the table
      onDragEnd={onDragEnd}
    >
      <div
        ref={gameRef}
        className="game"
        onPointerOver={onPointerOver}
        onPointerLeave={onPointerLeave}
        onClick={deselectOutside}
      >
        {renaming && (
          <NameDialog
            name={me?.name ?? ''}
            onRename={onRename}
            onClose={() => setRenaming(false)}
          />
        )}
        {winner && (
          <GameOverDialog
            winnerName={winner.id === view.me ? null : winner.name}
            onClose={() => setSeenEndOf(view.gameNumber ?? 0)}
          />
        )}
        {starting && (
          <TurnDialog
            title="Iniciar partida"
            question="¿Quién empieza?"
            confirm="Iniciar"
            warning={inProgress ? GATHER_WARNING : undefined}
            players={view.players.filter((p) => p.connected)}
            onConfirm={(first, clockwise) => send({ type: 'start', clockwise, ...(first && { first }) })}
            onClose={() => setStarting(false)}
          />
        )}
        {assigningTurn && (
          <TurnDialog
            title="Asignar turno"
            question="¿A quién le toca?"
            confirm="Asignar"
            players={view.players.filter((p) => p.connected)}
            turn={view.turn}
            onConfirm={(player, clockwise) => send({ type: 'setTurn', clockwise, ...(player && { player }) })}
            onClose={() => setAssigningTurn(false)}
          />
        )}
        {question && <ConfirmDialog question={question} onClose={() => setAsking(null)} />}
        {choosingOptions && (
          <OptionsDialog
            playersShown={playersShown}
            onTogglePlayers={togglePlayers}
            background={background}
            onBackground={setBackground}
            onClose={() => setChoosingOptions(false)}
          />
        )}
        {sharing && <ShareDialog url={location.href} onClose={() => setSharing(false)} />}
        {ringsOwner?.rings && (
          <RingsDialog
            rings={ringsOwner.rings}
            owner={ringsOwner.id === view.me ? null : ringsOwner.name}
            onClose={() => setRingsOf(null)}
            others={view.players.filter((p) => p.id !== view.me)}
            onCopy={(ring) => send({ type: 'copyRing', ring })}
            onUse={(ring, used) => send({ type: 'markRing', ring, used })}
            onUseEnergy={
              view.hand.some((c) => canBeInstant(c.kind))
                ? () => {
                    setRingsOf(null)
                    setChoosingEnergy(true)
                  }
                : undefined
            }
            onCount={(ring, by) => send({ type: 'changeRingCounter', ring, by })}
            onSwap={(ring) => setAsking({ about: 'swapRing', ring })}
            onDiscard={(ring) => setAsking({ about: 'discardRing', ring })}
          />
        )}
        {swapping && me && (
          <SwapTokensDialog
            me={me}
            others={view.players.filter((p) => p.id !== view.me)}
            onSwap={(playerId) => send({ type: 'swapTokens', with: playerId })}
            onClose={() => setSwapping(false)}
          />
        )}
        {showingRings && <AllRingsDialog players={view.players} me={view.me} onClose={() => setShowingRings(false)} />}
        {helping && <HelpDialog onClose={() => setHelping(false)} />}
        {choosingPeek && (
          <PeekCountDialog
            deckCount={view.deckCount}
            onSubmit={(count) => {
              setChoosingPeek(false)
              send({ type: 'peekDeck', count })
            }}
            onClose={() => setChoosingPeek(false)}
          />
        )}
        {view.peek ? (
          <PeekDialog
            key={view.peek.map((c) => c.id).join()}
            cards={view.peek}
            restCount={view.deckCount}
            send={send}
          >
            {zoomPreview}
          </PeekDialog>
        ) : view.deckSearch ? (
          <SearchDialog
            key="deck"
            pile="deck"
            cards={view.deckSearch}
            send={send}
            onClose={() => send({ type: 'searchDeck', open: false })}
          >
            {zoomPreview}
          </SearchDialog>
        ) : shown && shownBy ? (
          <ShownCardsDialog key={shown.from} owner={shownBy} cards={shown.cards} send={send}>
            {zoomPreview}
          </ShownCardsDialog>
        ) : choosingShow ? (
          <ShowHandDialog
            key="show"
            cards={view.hand}
            players={audience}
            send={send}
            onClose={() => setChoosingShow(false)}
          >
            {zoomPreview}
          </ShowHandDialog>
        ) : choosingEnergy ? (
          <EnergyDialog
            key="energy"
            cards={view.hand}
            onConfirm={(cardIds) => send({ type: 'useEnergy', cardIds })}
            onClose={() => setChoosingEnergy(false)}
          >
            {zoomPreview}
          </EnergyDialog>
        ) : searchingDiscard ? (
          <SearchDialog
            key="discard"
            pile="discard"
            cards={view.discard}
            send={send}
            playAt={playAt}
            onClose={() => setSearchingDiscard(false)}
          >
            {zoomPreview}
          </SearchDialog>
        ) : (
          zoomPreview
        )}
        {menu && (
          <PileMenu x={menu.x} y={menu.y} items={menuItems(menu.of)} onClose={closeMenu} />
        )}
        {playersShown && (
          <header className="players">
            <button onClick={leave} className="leave">
              ← Salir
            </button>
            <ul>
              {view.players.map((p) => (
                <li
                  key={p.id}
                  data-player-id={p.id}
                  data-seat={p.seat}
                  className={['player', p.id === view.me ? 'me' : '', p.connected ? '' : 'offline']
                    .filter(Boolean)
                    .join(' ')}
                >
                  <span className="seat-dot" />
                  {p.id === view.turn?.player && <TurnIcon isMe={p.id === view.me} />}
                  {p.id === view.me ? (
                    <button
                      className="player-name"
                      aria-label={`Editar mi nombre (${p.name})`}
                      title="Editar mi nombre"
                      onClick={() => setRenaming(true)}
                    >
                      {p.name} <span aria-hidden="true">✎</span>
                    </button>
                  ) : (
                    <span className="player-name">{p.name}</span>
                  )}
                  <span className="player-count">{p.handCount} cartas</span>
                  {activitiesOf(p, view.players).map((activity) => (
                    <span key={activity} className="player-searching">
                      {activity}
                    </span>
                  ))}
                  {!p.connected && (
                    <button
                      className="player-remove"
                      aria-label={`Sacar a ${p.name}`}
                      title={`Sacar a ${p.name}`}
                      onClick={() => setAsking({ about: 'removePlayer', playerId: p.id })}
                    >
                      ✕
                    </button>
                  )}
                </li>
              ))}
            </ul>
          </header>
        )}

        <div className="board">
          <div className="table-wrap">
          <Table
            ref={tableRef}
            cards={view.table}
            background={background}
            players={view.players}
            current={view.turn?.player}
            me={view.me}
            seat={seat}
            justDroppedId={dropped?.version === view.version ? dropped.id : undefined}
            selectedId={sel?.zone === 'table' ? sel.id : undefined}
            onSelect={(id) => toggle('table', id)}
            onFlip={flipOnTable}
            onHover={setHovered}
            focusId={toFocus && !toFocus.provisional ? toFocus.id : undefined}
            onFocused={() => setFocusNext(null)}
          />
          <PlayerCorners players={view.players} winner={view.winner?.id} current={view.turn?.player} me={view.me} seat={seat} onOpenMenu={(e) => openMenuBelow(e, 'tokens')} onOpenRings={setRingsOf} onTakeRing={view.game === 'expansion' ? () => send({ type: 'takeRing' }) : undefined} />
          <MoveNotices lastMove={view.lastMove} me={view.me} />
          {/* Floats over the bottom of the table so selecting a card never
              shifts the layout. */}
          {sel && selectedCard && (
            <ActionBar
              selection={sel}
              label={
                  selectedCard.kind && !faceDownIds.has(sel.id)
                    ? CARD_LABELS[selectedCard.kind]
                    : 'Carta boca abajo'
                }
                onFlipInHand={() => {
                  flipInHand(sel.id)
                  setSelected(null)
                }}
              how={how}
              act={act}
              onClose={closeActions}
              menuOpen={menu?.of === 'card'}
              onMore={(e) => openMenuBelow(e, 'card')}
              // Not act(): the card stays selected, to go on turning it.
              onRotate={(by) => rotateOnTable(sel.id, by)}
              rotation={'rotation' in selectedCard ? selectedCard.rotation : 0}
              playAt={playAt}
              lifeGems={
                'rotation' in selectedCard && selectedCard.kind && isObject(selectedCard.kind)
                  ? lifeGemsOf(selectedCard.kind, selectedCard)
                  : undefined
              }
              // Not act(), for the same reason.
              onChangeLifeGems={(by) => send({ type: 'changeLifeGems', cardId: sel.id, by })}
              tableCard={'rotation' in selectedCard ? selectedCard : undefined}
              onChangeCounter={(by) => send({ type: 'changeCounter', cardId: sel.id, by })}
            />
          )}
          </div>

          <aside className="piles">
            <Pile
              name="Mazo"
              data-pile="deck"
              count={view.deckCount}
              top={view.deckCount > 0 ? 'back' : undefined}
              next={view.deckCount > 1 ? 'back' : undefined}
              source={view.deckCount > 0 ? { from: 'deck' } : null}
              onClick={drawOne}
              onContextMenu={(e) => openMenu(e, 'deck')}
              onMore={view.deckCount > 0 ? (e) => openMenuBelow(e, 'deck') : undefined}
              disabled={view.deckCount === 0}
              title="Robar una carta (clic derecho: más opciones)"
            >
              {view.deckCount > 1 && <ShuffleAnimation shuffles={view.shuffles} />}
            </Pile>
            <Pile
              name="Descarte"
              data-pile="discard"
              count={view.discard.length}
              top={discardTop?.kind}
              next={view.discard.at(-2)?.kind}
              source={discardTop ? { from: 'discard', cardId: discardTop.id } : null}
              onClick={() => setSearchingDiscard(true)}
              onContextMenu={(e) => openMenu(e, 'discard')}
              onMore={discardTop ? (e) => openMenuBelow(e, 'discard') : undefined}
              title="Ver el descarte (clic derecho: más opciones)"
            />

            <div className="side-buttons">
              <TokenSupply onAsk={(token) => send({ type: 'askToken', token })} />
              <UndoButton action={view.canUndo} onUndo={() => send({ type: 'undo' })} />
              <button
                className="game-options"
                aria-label="Menú"
                title="Menú"
                aria-haspopup="menu"
                onClick={(e) => openMenuBelow(e, 'game')}
              >
                ☰
              </button>
              {chat && (
                <Chat
                  messages={chat.messages}
                  log={chat.log}
                  me={view.me}
                  open={chatting}
                  onOpen={() => setChatting(true)}
                  onClose={() => setChatting(false)}
                  onSend={chat.send}
                />
              )}
            </div>
          </aside>
        </div>

        <div className="hand-row">
          <Hand
            cards={view.hand}
            selectedId={sel?.zone === 'hand' ? sel.id : undefined}
            faceDownIds={faceDownIds}
            onSelect={(id) => toggle('hand', id)}
            onFlip={flipInHand}
            onHover={setHovered}
          />
          <div className="hand-buttons">
            {showing ? (
              <button className="show-hand primary" onClick={() => send({ type: 'stopShowing', owner: view.me })}>
                Dejar de mostrar
              </button>
            ) : (
              <button
                className="show-hand"
                title="Mostrarle cartas de mi mano a un solo jugador"
                disabled={view.hand.length === 0 || audience.length === 0}
                onClick={() => setChoosingShow(true)}
              >
                Mostrar
              </button>
            )}
            <button
              className={view.turn?.player === view.me ? 'primary' : undefined}
              title="Terminar el turno"
              disabled={!canPass(view.players, view.turn, view.me)}
              onClick={() => view.turn && send({ type: 'pass', player: view.turn.player })}
            >
              Paso
            </button>
          </div>
        </div>
      </div>
    </DragDropProvider>
  )
}

/** In the bar, or in its ⋯ menu on phones. */
const TO_DECK = [
  { label: 'Arriba del mazo', position: 'top' },
  { label: 'Abajo del mazo', position: 'bottom' },
] as const

/** Also in one or the other. "Girar" is in the middle, between the two directions. */
const turnsOf = (rotation: number) => [
  { label: 'Girar a la izquierda', icon: '↺', by: -ROTATION_STEP, hint: 'Girar a la izquierda (E)' },
  { label: 'Girar', by: toNextRightAngle(rotation), hint: 'Girar hasta el próximo ángulo recto' },
  { label: 'Girar a la derecha', icon: '↻', by: ROTATION_STEP, hint: 'Girar a la derecha (R)' },
]

const USE_LABELS = { used: 'Usar', consumed: 'Consumir', exploded: 'Explotar' }

function ActionBar(props: {
  selection: NonNullable<Selection>
  label: string
  /** Null if its effect can't be applied from where it is. */
  how: ReturnType<typeof howToUse>
  act: (a: ClientAction) => void
  onClose: () => void
  /** The ⋯ menu is open, over the bar. */
  menuOpen: boolean
  onMore: (e: MouseEvent<HTMLElement>) => void
  playAt: { x: number; y: number }
  onFlipInHand: () => void
  onRotate: (by: number) => void
  rotation: number
  /** Absent if the card can't have red gems. */
  lifeGems?: number
  onChangeLifeGems: (by: 1 | -1) => void
  tableCard?: TableCardView
  onChangeCounter: (by: 1 | -1) => void
}) {
  const { selection, act, playAt, onRotate } = props
  const cardId = selection.id
  // With "Usar", "Consumir" or "Explotar", which are more common, there is no room for both on a phone: it goes to ⋯ (see cardItems).
  const discard = (
    <button className={props.how ? 'wide-only' : undefined} onClick={() => act({ type: 'discard', cardId })}>
      Descartar
    </button>
  )
  // Without CloseWatcher, one Escape reaches both. The menu goes first.
  useCloseRequest(() => !props.menuOpen && props.onClose())
  return (
    <div className="action-bar" role="toolbar" aria-label={`Acciones: ${props.label}`}>
      <button className="action-bar-close" aria-label="Cerrar" onClick={props.onClose}>
        ✕
      </button>
      <strong>{props.label}</strong>
      {props.how && (
        <button onClick={() => act({ type: 'use', cardId })}>{USE_LABELS[props.how]}</button>
      )}
      {selection.zone === 'hand' && (
        <>
          <button onClick={props.onFlipInHand}>Voltear</button>
          <button onClick={() => act({ type: 'play', cardId, ...playAt, faceUp: true })}>
            Jugar boca arriba
          </button>
          <button onClick={() => act({ type: 'play', cardId, ...playAt, faceUp: false })}>
            Jugar boca abajo
          </button>
          {discard}
        </>
      )}
      {selection.zone === 'table' && (
        <>
          <button onClick={() => act({ type: 'flip', cardId })}>Voltear</button>
          {turnsOf(props.rotation).map(({ label, icon, by, hint }) => (
            <button key={label} className="wide-only" aria-label={icon && label} title={hint} onClick={() => onRotate(by)}>
              {icon ?? label}
            </button>
          ))}
          {props.lifeGems !== undefined && <LifeGemStepper count={props.lifeGems} onChange={props.onChangeLifeGems} />}
          {props.tableCard && <CounterStepper card={props.tableCard} onChange={props.onChangeCounter} />}
          <button onClick={() => act({ type: 'takeToHand', cardId })}>A mi mano</button>
          {discard}
        </>
      )}
      {/* index.css shows either these two and the turns, or ⋯, depending on the width of the screen. */}
      {TO_DECK.map(({ label, position }) => (
        <button key={position} className="wide-only" onClick={() => act({ type: 'returnToDeck', cardId, position })}>
          {label}
        </button>
      ))}
      <button className="bar-more" aria-label="Más acciones" aria-haspopup="menu" onClick={props.onMore}>
        ⋯
      </button>
    </div>
  )
}

function findSelected(view: PlayerView, s: Selection) {
  if (!s) return null
  if (s.zone === 'hand') return view.hand.find((c) => c.id === s.id) ?? null
  return view.table.find((c) => c.id === s.id) ?? null
}
