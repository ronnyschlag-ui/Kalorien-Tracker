import { addDays, formatLong, today } from '../lib/date'

export default function DateNav({ date, setDate }: { date: string; setDate: (d: string) => void }) {
  return (
    <div className="datenav">
      <button className="icon-btn" onClick={() => setDate(addDays(date, -1))} aria-label="Vortag">
        ◀
      </button>
      <label className="datelabel">
        {formatLong(date)}
        <input type="date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} />
      </label>
      <button className="icon-btn" onClick={() => setDate(addDays(date, 1))} aria-label="Nächster Tag">
        ▶
      </button>
      {date !== today() && (
        <button className="btn small" onClick={() => setDate(today())}>
          Heute
        </button>
      )}
    </div>
  )
}
