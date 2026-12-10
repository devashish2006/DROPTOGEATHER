import { format, parseISO } from "date-fns";
import { Card } from "@/components/ui/primitives";

/**
 * One metric per day as thin bars (single series: one brand hue, no legend).
 * Hover/focus a bar for its exact value; the visually hidden table is the
 * accessible view of the same numbers. Pure CSS, so it renders on the server.
 */
export function DailyChart({ title, total, data, valueKey, unit }) {
  const values = data.map((d) => Number(d[valueKey] || 0));
  const max = Math.max(1, ...values);
  const first = data[0]?.day;
  const last = data[data.length - 1]?.day;

  return (
    <Card className="p-5">
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="text-sm text-ink-500">{title}</h3>
        <span className="text-xs text-ink-400">Last {data.length} days</span>
      </div>
      <div className="mt-1 text-2xl font-semibold tracking-tight text-ink-950">{total.toLocaleString()}</div>

      <div className="relative mt-4" aria-hidden="true">
        <div className="pointer-events-none absolute inset-x-0 top-0 border-t border-dashed border-line" />
        <span className="pointer-events-none absolute -top-2 right-0 bg-white pl-1 text-[10px] text-ink-400">{max}</span>
        <div className="flex h-28 items-end gap-[2px]">
          {data.map((d, i) => {
            const v = values[i];
            return (
              <div key={d.day} className="group relative flex h-full flex-1 items-end">
                <div
                  className="w-full rounded-t-[4px] bg-brand-500 transition-colors group-hover:bg-brand-700"
                  style={{ height: v ? `${Math.max(4, (v / max) * 100)}%` : "2px", opacity: v ? 1 : 0.25 }}
                />
                <div className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-1.5 hidden -translate-x-1/2 rounded-lg bg-ink-950 px-2 py-1 text-[11px] whitespace-nowrap text-white shadow-lift group-hover:block">
                  {format(parseISO(d.day), "MMM d")}: <span className="font-semibold">{v.toLocaleString()}</span> {unit}
                </div>
              </div>
            );
          })}
        </div>
        <div className="mt-1.5 flex justify-between text-[10px] text-ink-400">
          <span>{first && format(parseISO(first), "MMM d")}</span>
          <span>{last && format(parseISO(last), "MMM d")}</span>
        </div>
      </div>

      <table className="sr-only">
        <caption>{title} per day</caption>
        <tbody>
          {data.map((d, i) => (
            <tr key={d.day}>
              <th scope="row">{d.day}</th>
              <td>{values[i]}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}
