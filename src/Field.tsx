/** A number with its unit, with a visible label unless a table names it. */
export function Field({
  name,
  value,
  unit,
  update,
  bare,
  whole = unit !== '%',
}: {
  name: string
  value: number
  unit: string
  update: (n: number) => void
  bare?: boolean
  whole?: boolean
}) {
  const box = (
    <span className="number">
      <input
        type="number"
        aria-label={name}
        step={whole ? 1 : 'any'}
        // Phones hide the minus sign on the decimal keypad.
        inputMode={whole ? 'numeric' : 'text'}
        value={Number.isFinite(value) ? value : ''}
        onChange={(e) => update(e.target.valueAsNumber)}
      />
      {unit}
    </span>
  )
  return bare ? (
    box
  ) : (
    <label>
      {name}
      {box}
    </label>
  )
}
