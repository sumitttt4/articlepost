import { Bar as RBar, BarChart, CartesianGrid, Cell, XAxis, YAxis } from "recharts"
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { weekVar } from "./bits"

const dailyConfig = { pct: { label: "Done", color: "var(--wk1)" } } satisfies ChartConfig
const catConfig = { done: { label: "Completed", color: "var(--wk4)" }, goal: { label: "Goal", color: "var(--border)" } } satisfies ChartConfig

export function DailyChart({ daily, todayDay }: { daily: { day: number; pct: number; count: number }[]; todayDay: number | null }) {
  const data = daily.map((d) => ({ day: d.day, pct: Math.round(d.pct * 100), count: d.count }))
  return (
    <Card className="min-w-0">
      <CardHeader>
        <CardTitle>Daily habit count</CardTitle>
        <CardDescription>Share of your habits done each day</CardDescription>
      </CardHeader>
      <CardContent>
        <ChartContainer config={dailyConfig} className="aspect-auto h-52 w-full">
          <BarChart data={data} margin={{ left: -18, right: 4, top: 6 }}>
            <CartesianGrid vertical={false} strokeDasharray="3 3" />
            <XAxis dataKey="day" tickLine={false} axisLine={false} interval={0} tick={{ fontSize: 10 }} tickFormatter={(d: number) => (d === 1 || d % 5 === 0 ? String(d) : "")} />
            <YAxis domain={[0, 100]} ticks={[0, 25, 50, 75, 100]} tickFormatter={(v: number) => `${v}%`} tickLine={false} axisLine={false} tick={{ fontSize: 10 }} />
            <ChartTooltip cursor={false} content={<ChartTooltipContent hideLabel={false} labelFormatter={(_, p) => `Day ${p?.[0]?.payload?.day}`} formatter={(v) => [`${v}%`, " done"]} />} />
            <RBar dataKey="pct" radius={[4, 4, 0, 0]} maxBarSize={18}>
              {data.map((d) => <Cell key={d.day} fill={weekVar(Math.ceil(d.day / 7))} fillOpacity={todayDay === d.day ? 1 : 0.7} />)}
            </RBar>
          </BarChart>
        </ChartContainer>
      </CardContent>
    </Card>
  )
}

export function CategoryChart({ cats }: { cats: Record<string, { done: number; goal: number }> }) {
  const data = Object.entries(cats).map(([cat, v]) => ({ cat, done: v.done, goal: v.goal }))
  return (
    <Card className="min-w-0">
      <CardHeader>
        <CardTitle>Habit count by category</CardTitle>
        <CardDescription>Days completed against goal, this month</CardDescription>
      </CardHeader>
      <CardContent>
        {data.length ? (
          <ChartContainer config={catConfig} className="aspect-auto w-full" style={{ height: Math.max(120, data.length * 44 + 30) }}>
            <BarChart data={data} layout="vertical" margin={{ left: 4, right: 12 }} barGap={-14}>
              <CartesianGrid horizontal={false} strokeDasharray="3 3" />
              <XAxis type="number" tickLine={false} axisLine={false} tick={{ fontSize: 10 }} allowDecimals={false} />
              <YAxis type="category" dataKey="cat" tickLine={false} axisLine={false} width={72} tick={{ fontSize: 12 }} />
              <ChartTooltip cursor={false} content={<ChartTooltipContent />} />
              <RBar dataKey="goal" fill="var(--color-goal)" radius={6} barSize={14} />
              <RBar dataKey="done" fill="var(--color-done)" radius={6} barSize={14} />
            </BarChart>
          </ChartContainer>
        ) : <p className="text-muted-foreground text-sm">Add habits to see categories.</p>}
      </CardContent>
    </Card>
  )
}
