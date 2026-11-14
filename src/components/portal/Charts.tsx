"use client";
import { Bar, BarChart, CartesianGrid, Cell, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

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
