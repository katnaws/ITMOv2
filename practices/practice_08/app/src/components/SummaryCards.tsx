import { CheckCheck, Clock3, ListTodo, TriangleAlert } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import type { Dashboard } from '@/lib/api';
import { courseWord } from '@/lib/format';

interface SummaryCardsProps {
  dashboard: Dashboard;
  courseCount: number;
}

export function SummaryCards({ dashboard, courseCount }: SummaryCardsProps) {
  const items = [
    {
      label: 'Всего заданий',
      value: dashboard.total,
      note: `${courseCount} ${courseWord(courseCount)} в пространстве`,
      icon: ListTodo,
      toneClass: 'stat-tone-purple',
    },
    {
      label: 'В работе',
      value: dashboard.by_status.in_progress,
      note: 'Шаг за шагом к результату',
      icon: Clock3,
      toneClass: 'stat-tone-blue',
    },
    {
      label: 'Выполнено',
      value: dashboard.by_status.done,
      note: dashboard.total ? `${dashboard.progress_percent}% от всех заданий` : 'Здесь будут ваши успехи',
      icon: CheckCheck,
      toneClass: 'stat-tone-teal',
    },
    {
      label: 'Просрочено',
      value: dashboard.overdue.length,
      note: dashboard.overdue.length ? 'Стоит уделить внимание' : 'Всё вовремя',
      icon: TriangleAlert,
      toneClass: 'stat-tone-orange',
    },
  ];

  return (
    <section aria-label="Сводка заданий" className="grid grid-cols-2 gap-3.5 xl:grid-cols-4">
      {items.map(({ label, value, note, icon: Icon, toneClass }) => (
        <Card key={label} className="rounded-xl border-border shadow-none">
          <CardContent className="p-4 sm:p-5">
            <div className="flex items-center justify-between gap-2 text-xs font-semibold text-muted-foreground">
              <span>{label}</span>
              <span className={`grid h-8 w-8 place-items-center rounded-lg ${toneClass}`}>
                <Icon aria-hidden="true" className="h-[18px] w-[18px]" />
              </span>
            </div>
            <strong
              data-testid={`kpi-${label}`}
              className="mt-2.5 block text-3xl font-extrabold tracking-tight text-foreground"
            >
              {value}
            </strong>
            <p className="mt-1.5 text-[11px] text-muted-foreground">{note}</p>
          </CardContent>
        </Card>
      ))}
    </section>
  );
}

export function SummarySkeleton() {
  return (
    <div className="grid grid-cols-2 gap-3.5 xl:grid-cols-4">
      {[0, 1, 2, 3].map((index) => (
        <Card key={index} className="rounded-xl border-border shadow-none">
          <CardContent className="flex flex-col gap-3 p-4 sm:p-5">
            <div className="flex items-center justify-between">
              <Skeleton className="h-3.5 w-24" />
              <Skeleton className="h-8 w-8 rounded-lg" />
            </div>
            <Skeleton className="h-8 w-14" />
            <Skeleton className="h-3 w-32" />
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
