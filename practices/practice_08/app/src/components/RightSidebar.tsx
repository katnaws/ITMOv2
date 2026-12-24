import type { CSSProperties } from 'react';
import { Activity, CalendarDays, Sparkles } from 'lucide-react';
import { Card } from '@/components/ui/card';
import type { Dashboard, Task, TaskStatus } from '@/lib/api';
import { STATUS_LABELS } from '@/lib/format';

interface RightSidebarProps {
  dashboard: Dashboard;
  tasks: Task[];
}

export function RightSidebar({ dashboard, tasks }: RightSidebarProps) {
  const nearest = tasks.filter((task) => task.status !== 'done').slice(0, 4);
  const ringStyle = { '--progress': `${dashboard.progress_percent}%` } as CSSProperties;

  return (
    <aside className="grid gap-5 md:grid-cols-2 xl:flex xl:flex-col">
      <Card className="rounded-xl border-border p-5 shadow-none">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-extrabold tracking-tight">Твой прогресс</h2>
          <Sparkles aria-hidden="true" className="h-[18px] w-[18px] text-primary/70" />
        </div>

        <div
          role="progressbar"
          aria-label="Доля выполненных заданий"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={dashboard.progress_percent}
          style={ringStyle}
          className="study-progress-ring mx-auto mt-4"
        >
          <div className="flex h-full w-full flex-col items-center justify-center rounded-full bg-card">
            <strong data-testid="kpi-progress" className="text-3xl font-extrabold tracking-tight text-foreground">
              {dashboard.progress_percent}%
            </strong>
            <small className="mt-0.5 text-[11px] text-muted-foreground">выполнено</small>
          </div>
        </div>

        <p className="mt-3.5 text-center text-xs text-muted-foreground">
          {dashboard.by_status.done} из {tasks.length} заданий позади
        </p>

        <div className="mt-4 flex flex-col gap-2.5 text-xs text-muted-foreground">
          {(Object.keys(STATUS_LABELS) as TaskStatus[]).map((status) => (
            <div key={status} className="flex items-center justify-between">
              <span className="flex items-center gap-2">
                <i
                  className={`inline-block h-2 w-2 rounded-full ${
                    status === 'done'
                      ? 'bg-primary'
                      : status === 'in_progress'
                        ? 'bg-[#ebbe6a]'
                        : 'bg-[#d9d9e7]'
                  }`}
                />
                {STATUS_LABELS[status]}
              </span>
              <strong className="font-bold text-foreground/80">{dashboard.by_status[status]}</strong>
            </div>
          ))}
        </div>
      </Card>

      <Card className="rounded-xl border-border p-5 shadow-none">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-extrabold tracking-tight">На горизонте</h2>
          <CalendarDays aria-hidden="true" className="h-[18px] w-[18px] text-muted-foreground" />
        </div>

        {nearest.length > 0 ? (
          <div className="mt-3 divide-y divide-border">
            {nearest.map((task) => {
              const parsed = new Date(`${task.deadline}T12:00:00Z`);
              const day = parsed.getUTCDate();
              const month = parsed
                .toLocaleDateString('ru-RU', { timeZone: 'UTC', month: 'short' })
                .replace('.', '');
              return (
                <div key={task.id} className="flex items-center gap-3 py-3 first:pt-1 last:pb-0">
                  <div
                    className={`flex h-12 w-10 shrink-0 flex-col items-center justify-center rounded-lg ${
                      task.overdue ? 'bg-[#fcf0eb] text-[#c4775c]' : 'bg-[#f4f3f9] text-[#7c7491]'
                    }`}
                  >
                    <strong className="text-base font-extrabold leading-none">{day}</strong>
                    <small className="mt-1 text-[10px]">{month}</small>
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-xs font-bold text-foreground/85">{task.title}</p>
                    <p className="mt-1 text-[11px] text-muted-foreground">
                      {task.overdue
                        ? 'Срок прошёл'
                        : task.days_left === 0
                          ? 'Сегодня'
                          : task.days_left === 1
                            ? 'Завтра'
                            : `Через ${task.days_left} дн.`}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <p className="mt-4 text-xs text-muted-foreground">Незавершённых заданий пока нет.</p>
        )}
      </Card>

      <div className="flex gap-3 rounded-xl border border-[#e5def8] bg-[#f0ecf9] p-4 text-[#6d59a0] md:col-span-2 xl:col-span-1">
        <Activity aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
        <div className="min-w-0">
          <h3 className="text-xs font-extrabold">В своём темпе</h3>
          <p className="mt-1 break-words text-xs leading-relaxed text-[#7f6ead]">
            {dashboard.next_task
              ? `Следующий шаг — «${dashboard.next_task.title}».`
              : 'Одно небольшое задание — уже хорошее начало.'}
          </p>
        </div>
      </div>
    </aside>
  );
}
