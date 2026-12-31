/** − (icon) 2 +, in the action bar. */
export function Stepper(props: {
  image: string
  count: number
  addLabel: string
  removeLabel: string
  onChange: (by: 1 | -1) => void
}) {
  const { image, count, addLabel, removeLabel, onChange } = props
  return (
    <span className="stepper">
      <button aria-label={removeLabel} title={removeLabel} disabled={count === 0} onClick={() => onChange(-1)}>
        −
      </button>
      <img src={image} alt="" draggable={false} />
      {count}
      <button aria-label={addLabel} title={addLabel} onClick={() => onChange(1)}>
        +
      </button>
    </span>
  )
}
