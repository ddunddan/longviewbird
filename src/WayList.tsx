export type WayRow = {
  name: string
  lead: string
  note?: string
  apply?: () => void
}

/** Changes to try, each with what it leads to and a button that applies it. */
export const WayList = ({ rows }: { rows: WayRow[] }) => (
  <ul className="fireWays">
    {rows.map((w) => (
      <li key={w.name}>
        <h3>{w.name}</h3>
        <span>
          <b>{w.lead}</b>
          {w.note && <small>{w.note}</small>}
        </span>
        {w.apply && (
          <button aria-label={`적용: ${w.name}`} onClick={w.apply}>
            적용
          </button>
        )}
      </li>
    ))}
  </ul>
)
