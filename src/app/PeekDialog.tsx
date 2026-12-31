/**
 * Looking at the first cards of the deck, to put them back in any order
 * (Intuición). See docs/architecture.md, §18.
 *
 * The row IS the deck, in draw order. "The rest of the deck" is one more item of
 * the same sortable list: cards to its left go on top, cards to its right go to
 * the bottom. So there is a single order to keep, and what you see is the result.
 */
import { closestCenter } from '@dnd-kit/collision'
import { DragDropProvider, type DragEndEvent } from '@dnd-kit/react'
import { isSortable, useSortable } from '@dnd-kit/react/sortable'
import { useId, useState, type ReactNode } from 'react'
import { CARD_LABELS } from '../shared/cards'
import type { CardId } from '../shared/game'
import type { ClientAction } from '../shared/protocol'
import type { VisibleCard } from '../shared/view'
import { Card } from './Card'
import { CardButton } from './CardButton'
import { CloseButton } from './CloseButton'
import { CountAction } from './CountAction'
import { handSensors, plugins } from './dnd'
import { useModal } from './useModal'

/** Stands for the rest of the deck in the order. Can't clash with ids like "c12". */
const REST = 'rest'

interface Props {
  cards: VisibleCard[]
  /** Cards left in the deck. */
  restCount: number
  send: (action: ClientAction) => void
  /** Overlays that must appear above the modal. */
  children?: ReactNode
}

export function PeekDialog({ cards, restCount, send, children }: Props) {
  const ref = useModal()
  const titleId = useId()
  const [order, setOrder] = useState<string[]>(() => [...cards.map((c) => c.id), REST])
  const [selectedId, setSelectedId] = useState<CardId>()
  const selected = cards.find((c) => c.id === selectedId)
  const rest = order.indexOf(REST)

  function moveTo(id: string, index: number) {
    setOrder((o) => o.filter((x) => x !== id).toSpliced(index, 0, id))
  }

  function onDragEnd({ canceled, operation: { source } }: DragEndEvent) {
    if (!canceled && isSortable(source)) moveTo(String(source.id), source.index)
  }

  // `send` makes the cards leave my view at once (predict.ts), which removes this dialog.
  const confirm = () => send({ type: 'returnPeeked', top: order.slice(0, rest), bottom: order.slice(rest + 1) })
  const cancel = () => send({ type: 'returnPeeked', top: cards.map((c) => c.id), bottom: [] })

  const count = cards.length
  const at = selected ? order.indexOf(selected.id) : -1
  // See Hand.tsx: a new group makes dnd-kit take our order back after each drag.
  const group = `peek:${order.join()}`

  return (
    // Escape closes the dialog, which cancels. A click outside doesn't: it would be
    // easy to lose the arrangement by accident.
    <dialog ref={ref} className="search-dialog" aria-labelledby={titleId} onClose={cancel}>
      <div className="search-content">
        <header>
          <h2 id={titleId}>{count === 1 ? 'Primera carta del mazo' : `Primeras ${count} cartas del mazo`}</h2>
        </header>
        <div className="search-cards">
          <p>Arrastrá las cartas: a la izquierda del mazo quedan arriba; a la derecha, abajo.</p>
          <DragDropProvider sensors={handSensors} plugins={plugins} onDragEnd={onDragEnd}>
            <ol className="peek-row">
              {order.map((id, index) => {
                const card = cards.find((c) => c.id === id)
                return (
                  <PeekItem key={id} id={id} index={index} group={group} fixed={!card}>
                    {(handleRef) =>
                      card ? (
                        <>
                          <CardButton
                            ref={handleRef}
                            card={card}
                            selected={id === selectedId}
                            onSelect={() => setSelectedId(id === selectedId ? undefined : id)}
                          />
                          <span className="peek-place">{index < rest ? `${index + 1}ª` : 'Abajo'}</span>
                        </>
                      ) : (
                        <>
                          <Card faceUp={false} decorative />
                          <span>Resto del mazo ({restCount})</span>
                        </>
                      )
                    }
                  </PeekItem>
                )
              })}
            </ol>
          </DragDropProvider>
        </div>
        {selected && (
          <div className="search-actions" role="toolbar" aria-label={`Acciones: ${CARD_LABELS[selected.kind]}`}>
            <strong>{CARD_LABELS[selected.kind]}</strong>
            <button aria-label="Mover a la izquierda" disabled={at === 0} onClick={() => moveTo(selected.id, at - 1)}>
              ←
            </button>
            <button
              aria-label="Mover a la derecha"
              disabled={at === order.length - 1}
              onClick={() => moveTo(selected.id, at + 1)}
            >
              →
            </button>
            <button onClick={() => moveTo(selected.id, 0)}>Arriba del mazo</button>
            <button onClick={() => moveTo(selected.id, order.length - 1)}>Abajo del mazo</button>
          </div>
        )}
        <footer className="dialog-footer">
          <button onClick={() => ref.current?.close()}>Cancelar</button>
          <button className="primary" onClick={confirm}>
            Listo
          </button>
        </footer>
      </div>
      {children}
    </dialog>
  )
}

function PeekItem(props: {
  id: string
  index: number
  group: string
  /** Can't be dragged, but the others move around it. */
  fixed: boolean
  children: (handleRef: (element: Element | null) => void) => ReactNode
}) {
  const { ref, handleRef } = useSortable({
    id: props.id,
    index: props.index,
    group: props.group,
    disabled: { draggable: props.fixed },
    sensors: handSensors,
    // The nearest place counts, so a card can be dropped past either end of the row.
    collisionDetector: closestCenter,
  })
  return (
    <li ref={ref} className={props.fixed ? 'peek-rest' : undefined}>
      {props.children(handleRef)}
    </li>
  )
}

/** The step before: how many cards to look at. */
export function PeekCountDialog({ deckCount, onSubmit, onClose }: {
  deckCount: number
  onSubmit: (count: number) => void
  onClose: () => void
}) {
  const ref = useModal()
  const titleId = useId()
  return (
    <dialog
      ref={ref}
      className="search-dialog count-dialog"
      aria-labelledby={titleId}
      onClose={onClose}
      onClick={(e) => e.target === e.currentTarget && ref.current?.close()}
    >
      <div className="search-content">
        <header>
          <h2 id={titleId}>Ver las primeras cartas</h2>
          <CloseButton onClick={() => ref.current?.close()} />
        </header>
        <div className="search-cards">
          <CountAction
            label="¿Cuántas cartas?"
            action="Ver"
            initial={Math.min(3, deckCount)}
            max={deckCount}
            disabled={deckCount === 0}
            onSubmit={onSubmit}
          />
        </div>
      </div>
    </dialog>
  )
}
