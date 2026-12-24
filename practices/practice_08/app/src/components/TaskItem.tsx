import { CalendarDays, Check, ChevronDown, Circle, Clock3, Pencil } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import type { Task, TaskStatus } from '@/lib/api';
import { STATUS_LABELS, formatDate, relativeDeadlineNote, shortDateLabel, type CourseTone } from '@/lib/format';
import { cn } from '@/lib/utils';

const COURSE_DOT_CLASS: Record<CourseTone, string> = {
  purple: 'course-dot-purple',
  blue: 'course-dot-blue',
  orange: 'course-dot-orange',
  teal: 'course-dot-teal',
};

interface TaskItemProps {
  task: Task;
  courseTone: CourseTone;
  highlighted: boolean;
  busy: boolean;
  onStatusChange: (task: Task, status: TaskStatus) => void;
  onMoveDeadline: (task: Task) => void;
}

export function TaskItem({ task, courseTone, highlighted, busy, onStatusChange, onMoveDeadline }: TaskItemProps) {
  const selectId = `task-${task.id}-status`;
  const isDone = task.status === 'done';

  return (
    <li
      data-testid={`task-${task.id}`}
      className={cn(
        'grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 border-b border-border/80 px-4 py-4 transition-colors hover:bg-[#fcfbff] sm:grid-cols-[minmax(0,1fr)_136px_138px] sm:px-6',
        highlighted && 'bg-accent/55',
      )}
    >
      <div className="col-span-2 flex min-w-0 items-start gap-3 sm:col-span-1 sm:items-center">
        <button
          type="button"
          disabled={busy}
          onClick={() => onStatusChange(task, isDone ? 'todo' : 'done')}
          aria-label={`${isDone ? 'Вернуть в задания' : 'Выполнить'}: ${task.title}`}
          className={cn(
            'mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-[5px] border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:opacity-50 sm:mt-0',
            isDone
              ? 'border-primary bg-primary text-primary-foreground'
              : 'border-[#d6d7e4] bg-card hover:border-primary',
          )}
        >
          {isDone && <Check aria-hidden="true" className="h-3.5 w-3.5" />}
        </button>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3
              className={cn(
                'break-words text-[13px] font-bold leading-snug text-[#3d3f54]',
                isDone && 'text-muted-foreground line-through',
              )}
            >
              {task.title}
            </h3>
            {highlighted && (
              <Badge variant="default" className="px-2 py-0 text-[10px]">
                Новое
              </Badge>
            )}
          </div>
          <span className={cn('mt-1.5 inline-flex items-center gap-1.5 text-[11px] font-semibold', COURSE_DOT_CLASS[courseTone])}>
            <span aria-hidden="true" className="h-1.5 w-1.5 rounded-[2px] bg-current" />
            {task.course}
          </span>
        </div>
      </div>

      <div
        className={cn(
          'ml-8 flex items-center gap-1.5 text-xs sm:ml-0',
          task.overdue ? 'text-destructive' : 'text-muted-foreground',
        )}
      >
        <CalendarDays aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
        <div className="leading-tight">
          <span className="font-semibold" title={formatDate(task.deadline)}>
            {shortDateLabel(task.deadline)}
          </span>
          <small className="ml-1.5 text-[10px] opacity-85 sm:ml-0 sm:mt-0.5 sm:block">
            {relativeDeadlineNote(task)}
          </small>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          disabled={busy}
          onClick={() => onMoveDeadline(task)}
          title={`Перенести срок (${formatDate(task.deadline)})`}
          aria-label={`Перенести срок задания «${task.title}»`}
          className="ml-0.5 h-7 w-7 text-primary hover:bg-secondary"
        >
          <Pencil aria-hidden="true" className="h-3.5 w-3.5" />
        </Button>
      </div>

      <div className="justify-self-end sm:justify-self-start">
        <label
          htmlFor={selectId}
          className={cn(
            'relative inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-[11px] font-bold transition-shadow focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-1',
            task.status === 'done'
              ? 'bg-[#eaf5ef] text-[#3d8168]'
              : task.status === 'in_progress'
                ? 'bg-[#fff6e4] text-[#9b7131]'
                : 'bg-[#f2f3f7] text-[#6d7184]',
          )}
        >
          <span aria-hidden="true" className="flex shrink-0">
            {task.status === 'done' ? (
              <Check className="h-3 w-3" />
            ) : task.status === 'in_progress' ? (
              <Clock3 className="h-3 w-3" />
            ) : (
              <Circle className="h-2.5 w-2.5" />
            )}
          </span>
          <select
            id={selectId}
            aria-label={`Статус задания «${task.title}»`}
            value={task.status}
            disabled={busy}
            onChange={(event) => onStatusChange(task, event.target.value as TaskStatus)}
            className="cursor-pointer appearance-none border-0 bg-transparent pr-3 text-[11px] font-bold text-inherit focus:outline-none disabled:cursor-not-allowed"
          >
            {(Object.keys(STATUS_LABELS) as TaskStatus[]).map((status) => (
              <option key={status} value={status}>
                {STATUS_LABELS[status]}
              </option>
            ))}
          </select>
          <ChevronDown aria-hidden="true" className="pointer-events-none h-3 w-3 shrink-0" />
        </label>
      </div>
    </li>
  );
}
