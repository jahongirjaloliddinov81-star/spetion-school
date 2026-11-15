"use client";
import { Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

const axis = { stroke: "var(--c-muted)", fontSize: 12, tickLine: false, axisLine: false } as const;
const tooltipStyle = { background: "var(--c-surface)", border: "1px solid var(--c-line)", borderRadius: 10, color: "var(--c-fg)", fontSize: 12 };

export function SubjectBars({ data, label }: { data: { name: string; value: number; color: string }[]; label: string }) {
  return (
    <figure aria-label={label} className="h-64 w-full">
      <ResponsiveContainer>
        <BarChart data={data} layout="vertical" margin={{ left: 8, right: 16, top: 4, bottom: 4 }}>
          <CartesianGrid horizontal={false} stroke="var(--c-line)" />
          <XAxis type="number" domain={[0, 5]} ticks={[0, 1, 2, 3, 4, 5]} {...axis} />
          <YAxis type="category" dataKey="name" width={110} {...axis} />
          <Tooltip cursor={{ fill: "var(--c-surface-2)" }} contentStyle={tooltipStyle} formatter={(v) => [Number(v).toFixed(2), label]} />
          <Bar dataKey="value" radius={[0, 6, 6, 0]} barSize={14} isAnimationActive>
            {data.map((d) => <Cell key={d.name} fill={d.color} />)}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </figure>
  );
}

export function TrendLine({ data, label }: { data: { label: string; value: number }[]; label: string }) {
  return (
    <figure aria-label={label} className="h-56 w-full">
      <ResponsiveContainer>
        <LineChart data={data} margin={{ left: -16, right: 8, top: 8, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke="var(--c-line)" />
          <XAxis dataKey="label" {...axis} />
          <YAxis domain={[1, 5]} ticks={[1, 2, 3, 4, 5]} {...axis} />
          <Tooltip contentStyle={tooltipStyle} formatter={(v) => [Number(v).toFixed(2), label]} />
          <Line type="monotone" dataKey="value" stroke="var(--c-primary)" strokeWidth={2.5} dot={{ r: 3, fill: "var(--c-primary)" }} />
        </LineChart>
      </ResponsiveContainer>
    </figure>
  );
}

/** Attendance rate per school day (0–100 %). */
export function RateLine({ data, label }: { data: { label: string; value: number }[]; label: string }) {
  return (
    <figure aria-label={label} className="h-60 w-full">
      <ResponsiveContainer>
        <LineChart data={data} margin={{ left: -12, right: 8, top: 8, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke="var(--c-line)" />
          <XAxis dataKey="label" {...axis} interval="preserveStartEnd" minTickGap={18} />
          <YAxis domain={[(min: number) => Math.max(0, Math.floor(min / 10) * 10 - 10), 100]} unit="%" {...axis} />
          <Tooltip contentStyle={tooltipStyle} formatter={(v) => [`${Number(v).toFixed(1)}%`, label]} />
          <Line type="monotone" dataKey="value" stroke="var(--c-primary)" strokeWidth={2.5} dot={false} activeDot={{ r: 4 }} />
        </LineChart>
      </ResponsiveContainer>
    </figure>
  );
}

/** Lessons per school day, split by attendance status. */
export function DailyStatusBars({ data, labels }: { data: { label: string; present: number; late: number; excused: number; absent: number }[]; labels: { present: string; late: string; excused: string; absent: string } }) {
  return (
    <figure aria-label={labels.present} className="h-60 w-full">
      <ResponsiveContainer>
        <BarChart data={data} margin={{ left: -12, right: 8, top: 8, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke="var(--c-line)" />
          <XAxis dataKey="label" {...axis} interval="preserveStartEnd" minTickGap={18} />
          <YAxis allowDecimals={false} {...axis} />
          <Tooltip cursor={{ fill: "var(--c-surface-2)" }} contentStyle={tooltipStyle} />
          <Legend wrapperStyle={{ fontSize: 12, color: "var(--c-muted)" }} />
          <Bar dataKey="present" name={labels.present} stackId="a" fill="#22c55e" />
          <Bar dataKey="late" name={labels.late} stackId="a" fill="#f59e0b" />
          <Bar dataKey="excused" name={labels.excused} stackId="a" fill="#71717a" />
          <Bar dataKey="absent" name={labels.absent} stackId="a" fill="#ef233c" radius={[4, 4, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </figure>
  );
}
