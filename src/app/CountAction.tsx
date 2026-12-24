import { useId, useState } from 'react'
import { MAX_COUNT } from '../shared/protocol'

interface Props {
  /** Visible label of the number input, e.g. "Cartas a robar". */
  label: string
  /** Text of the button, e.g. "Robar". */
  action: string
  initial: number
  max?: number
  disabled?: boolean
  onSubmit: (count: number) => void
}

/**
 * "[ n ] [Action]" — a number input plus a button that fires with that number.
 * Used for both drawing and dealing. The raw text is kept in state so the
 * field can be temporarily empty while typing; invalid values never submit.
 */
export function CountAction({ label, action, initial, max = MAX_COUNT, disabled, onSubmit }: Props) {
  const [text, setText] = useState(String(initial))
  const id = useId()
  const count = Number(text)
  const valid = text !== '' && Number.isInteger(count) && count >= 1 && count <= max

  return (
    <div className="count-action">
      <label htmlFor={id}>{label}</label>
      <div className="count-action-row">
        <input
          id={id}
          type="number"
          inputMode="numeric"
          min={1}
          max={max}
          value={text}
          aria-invalid={!valid}
          onChange={(e) => setText(e.target.value)}
        />
        <button disabled={disabled} onClick={() => valid && onSubmit(count)}>
          {action}
        </button>
      </div>
    </div>
  )
}
