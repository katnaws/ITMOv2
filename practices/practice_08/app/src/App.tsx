import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  CalendarDays,
  CheckCheck,
  ChevronDown,
  Code2,
  FlaskConical,
  LayoutDashboard,
  ListTodo,
  Plus,
  RefreshCw,
  Search,
} from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { CreateTaskDialog } from '@/components/CreateTaskDialog';
import { DeadlineDialog } from '@/components/DeadlineDialog';
import { HistoryDialog } from '@/components/HistoryDialog';
import { RightSidebar } from '@/components/RightSidebar';
import { SummaryCards, SummarySkeleton } from '@/components/SummaryCards';
import { TaskItem } from '@/components/TaskItem';
import {
  callTool,
  errorMessage,
  fetchState,
  getInitialMode,
  type Mode,
  type StudyState,
  type Task,
  type TaskStatus,
} from '@/lib/api';
import { COURSE_TONES, STATUS_LABELS, formatDate, longHeadingDate, sortTasks } from '@/lib/format';
import type { TaskDraft } from '@/lib/validation';
import { cn } from '@/lib/utils';

type ViewTab = 'overview' | 'tasks' | 'deadlines';

const VIEW_TITLES: Record<ViewTab, { crumb: string; heading: string }> = {
  overview: { crumb: 'Обзор', heading: 'Всё по плану.' },
  tasks: { crumb: 'Все задания', heading: 'Мои задания' },
  deadlines: { crumb: 'Дедлайны', heading: 'Ближайшие дедлайны' },
};

export default function App() {
  const [mode, setMode] = useState<Mode>(() => getInitialMode());
  const [data, setData] = useState<StudyState | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [actionError, setActionError] = useState('');
  const [toast, setToast] = useState('');
  const [view, setView] = useState<ViewTab>('overview');
  const [statusFilter, setStatusFilter] = useState<'all' | TaskStatus>('all');
  const [courseFilter, setCourseFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [deadlineTask, setDeadlineTask] = useState<Task | null>(null);
  const [busyTaskId, setBusyTaskId] = useState<number | null>(null);
  const [highlightId, setHighlightId] = useState<number | null>(null);

  const load = useCallback(async (targetMode: Mode = mode, quiet = false) => {
    if (!quiet) setLoading(true);
    setLoadError('');
    try {
      const next = await fetchState(targetMode);
      setData(next);
      return next;
    } catch (error) {
      if (!quiet) setLoadError(errorMessage(error));
      return null;
    } finally {
      if (!quiet) setLoading(false);
    }
  }, [mode]);

  useEffect(() => {
    setData(null);
    setCourseFilter('all');
    setStatusFilter('all');
    setSearch('');
    void load(mode, false);
  }, [mode, load]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(''), 4800);
    return () => window.clearTimeout(timer);
  }, [toast]);

  function switchMode(nextMode: Mode) {
    const url = new URL(window.location.href);
    if (nextMode === 'real') url.searchParams.delete('mode');
    else url.searchParams.set('mode', nextMode);
    window.history.replaceState({}, '', url);
    setMode(nextMode);
  }

  const replaceTask = (task: Task) =>
    setData((current) =>
      current ? { ...current, tasks: sortTasks([...current.tasks.filter((item) => item.id !== task.id), task]) } : current,
    );

  const handleCreate = useCallback(
    async (draft: TaskDraft) => {
      const created = await callTool<Task>(mode, 'add_task', { ...draft });
      replaceTask(created);
      setHighlightId(created.id);
      setActionError('');
      setCourseFilter((current) => (current === 'all' || current === created.course ? current : 'all'));
      setStatusFilter('all');
      setToast(`Задание «${created.title}» добавлено в список.`);
      await load(mode, true);
      return created;
    },
    [mode, load],
  );

  async function handleStatusChange(task: Task, nextStatus: TaskStatus) {
    setBusyTaskId(task.id);
    setActionError('');
    try {
      const updated = await callTool<Task>(mode, 'update_task_status', { task_id: task.id, status: nextStatus });
      replaceTask(updated);
      setToast(
        nextStatus === 'done'
          ? `Задание «${task.title}» выполнено!`
          : `Статус задания «${task.title}»: ${STATUS_LABELS[nextStatus]}.`,
      );
      await load(mode, true);
    } catch (error) {
      setActionError(`Не удалось изменить статус: ${errorMessage(error)}`);
    } finally {
      setBusyTaskId(null);
    }
  }

  async function handleDeadlineSave(task: Task, deadline: string) {
    const updated = await callTool<Task>(mode, 'update_task_deadline', { task_id: task.id, deadline });
    replaceTask(updated);
    setDeadlineTask(null);
    setToast(`Срок задания «${task.title}» перенесён на ${formatDate(deadline)}.`);
    await load(mode, true);
  }

  const tasks = data?.tasks ?? [];
  const courses = useMemo(() => [...new Set(tasks.map((task) => task.course))], [tasks]);
  const toneForCourse = (name: string) => COURSE_TONES[Math.max(0, courses.indexOf(name)) % COURSE_TONES.length];

  const filteredTasks = useMemo(() => {
    const query = search.trim().toLowerCase();
    return tasks.filter(
      (task) =>
        (statusFilter === 'all' || task.status === statusFilter) &&
        (courseFilter === 'all' || task.course === courseFilter) &&
        (!query || `${task.title} ${task.course}`.toLowerCase().includes(query)) &&
        (view !== 'deadlines' || task.status !== 'done'),
    );
  }, [tasks, statusFilter, courseFilter, search, view]);

  const modalLocked = createOpen || deadlineTask !== null || historyOpen || busyTaskId !== null;

  return (
    <div className="min-h-screen md:flex">
      {/* Фирменный тёмный сайдбар Study Space из практик 4–5 */}
      <aside className="flex flex-col bg-sidebar px-5 py-4 text-sidebar-foreground md:fixed md:inset-y-0 md:left-0 md:w-[236px] md:px-6 md:pt-8 md:pb-5">
        <div className="flex items-center justify-between md:block">
          <a
            href="#main-content"
            className="inline-flex items-center gap-2.5 rounded-lg text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <span className="grid h-10 w-10 place-items-center rounded-[11px] bg-[#2a2547] text-[#bcaaff]">
              <BookOpen aria-hidden="true" className="h-5 w-5" />
            </span>
            <span>
              <span className="block text-[21px] font-extrabold leading-none tracking-tight">
                study<span className="font-medium">space</span>
              </span>
              <small className="mt-1 block text-[9px] font-bold tracking-[2px] text-[#74778f]">
                ЛИЧНЫЙ КАБИНЕТ
              </small>
            </span>
          </a>
        </div>

        <div className="mt-8 hidden items-center gap-3 rounded-[10px] border border-[#303247] p-3 text-sm font-bold text-[#e5e5ef] md:flex">
          <span className="grid h-8 w-8 place-items-center rounded-lg bg-[#6960a2] text-white">S</span>
          <div>
            Моя учёба
            <small className="mt-0.5 block text-xs font-medium text-[#8a8ca5]">Этот семестр</small>
          </div>
        </div>

        <p className="mt-7 mb-2.5 hidden px-2.5 text-[10px] font-bold tracking-[1.6px] text-[#74768e] md:block">
          ПРОСТРАНСТВО
        </p>

        <nav aria-label="Основная навигация" className="mt-3 flex gap-1.5 md:mt-0 md:flex-col">
          {(
            [
              ['overview', 'Обзор', LayoutDashboard],
              ['tasks', 'Все задания', ListTodo],
              ['deadlines', 'Дедлайны', CalendarDays],
            ] as const
          ).map(([key, label, Icon]) => (
            <button
              key={key}
              type="button"
              onClick={() => {
                setView(key);
                setStatusFilter('all');
              }}
              className={cn(
                'flex flex-1 items-center justify-center gap-2 rounded-lg px-3 py-2.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:w-full md:flex-none md:justify-start md:gap-3 md:py-3 md:text-sm',
                view === key
                  ? 'bg-[#34304f] text-[#d2c4ff]'
                  : 'text-[#a7a9c0] hover:bg-[#24263e] hover:text-white',
              )}
            >
              <Icon aria-hidden="true" className="h-4 w-4 shrink-0 md:h-[18px] md:w-[18px]" />
              <span>{label}</span>
              {key === 'tasks' && (
                <span className="ml-auto hidden rounded bg-[#26293f] px-1.5 py-0.5 text-xs text-[#b2b4cc] md:inline">
                  {tasks.length}
                </span>
              )}
            </button>
          ))}
        </nav>

        <div className="mt-auto hidden pt-6 md:block">
          <div className="flex items-center gap-2 border-t border-[#2b2d43] px-2 py-3.5 text-xs">
            <span
              className={cn(
                'h-2 w-2 rounded-full',
                loadError ? 'bg-[#ed947c]' : 'bg-[#73c6a9] shadow-[0_0_0_3px_#22393c]',
              )}
            />
            <span>{loading ? 'Подключение…' : loadError ? 'Проверьте соединение' : 'MCP подключён'}</span>
          </div>

          <button
            type="button"
            onClick={() => setHistoryOpen(true)}
            className="mb-3 ml-1 inline-flex items-center gap-2 rounded-md px-2 py-1.5 text-xs text-[#b5b6ca] hover:bg-[#24263e] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Code2 aria-hidden="true" className="h-4 w-4" />
            История MCP-вызовов
          </button>

          <div className="flex items-center gap-2.5 border-t border-[#2b2d43] pt-4 text-xs text-[#dedee9]">
            <span className="grid h-8 w-8 place-items-center rounded-full bg-[#e0d3fe] font-bold text-[#4c398a]">
              Я
            </span>
            <div>
              Моё пространство
              <small className="block text-[11px] text-[#7d8099]">Study Tracker</small>
            </div>
          </div>
        </div>
      </aside>

      {/* Основная область */}
      <main id="main-content" className="min-w-0 flex-1 md:ml-[236px]">
        <div className="flex h-16 items-center justify-between gap-3 border-b border-border bg-card px-4 sm:h-[76px] sm:px-8">
          <div className="flex items-center gap-2.5 text-xs text-muted-foreground sm:text-[13px]">
            <span>Моя учёба</span>
            <span>/</span>
            <strong className="font-bold text-foreground">{VIEW_TITLES[view].crumb}</strong>
          </div>

          <div role="group" aria-label="Режим данных" className="flex gap-1 rounded-[9px] bg-[#f3f3f8] p-1">
            <button
              type="button"
              disabled={modalLocked}
              onClick={() => switchMode('real')}
              className={cn(
                'rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50 sm:px-3',
                mode === 'real' ? 'bg-card text-primary shadow-sm' : 'text-muted-foreground hover:text-foreground',
              )}
            >
              Мои задания
            </button>
            <button
              type="button"
              disabled={modalLocked}
              onClick={() => switchMode('demo')}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50 sm:px-3',
                mode === 'demo' ? 'bg-card text-primary shadow-sm' : 'text-muted-foreground hover:text-foreground',
              )}
            >
              <FlaskConical aria-hidden="true" className="h-3.5 w-3.5" />
              Демо
            </button>
          </div>
        </div>

        <div className="mx-auto max-w-[1440px] px-4 py-6 sm:px-8 sm:py-8">
          <header className="mb-6 flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="mb-1.5 text-[10px] font-extrabold tracking-[1.8px] text-muted-foreground">
                ТВОЙ УЧЕБНЫЙ РИТМ
              </div>
              <h1 className="text-2xl font-extrabold tracking-tight sm:text-[31px]">
                {VIEW_TITLES[view].heading}
              </h1>
              <p className="mt-1.5 text-xs text-muted-foreground sm:text-[13px]">
                {data ? longHeadingDate(data.dashboard.as_of) : 'Загружаем задания…'}
                <span className="mx-2">·</span>
                Этот семестр
              </p>
            </div>

            <Button
              type="button"
              disabled={loading || !data}
              onClick={() => setCreateOpen(true)}
              className="shadow-[0_3px_8px_rgba(115,87,223,0.22)]"
            >
              <Plus aria-hidden="true" />
              Добавить задание
            </Button>
          </header>

          {mode === 'demo' && (
            <div className="mb-5 flex items-center gap-2.5 rounded-lg border border-[#e3dcf8] bg-[#efecfb] px-3.5 py-2.5 text-xs font-semibold text-[#6f5bb0]">
              <FlaskConical aria-hidden="true" className="h-4 w-4 shrink-0" />
              <span>Деморежим: можно попробовать всё. Ваши задания хранятся отдельно.</span>
            </div>
          )}

          {actionError && (
            <Alert variant="destructive" role="alert" className="mb-5">
              <AlertCircle aria-hidden="true" className="h-4 w-4" />
              <AlertDescription>{actionError}</AlertDescription>
            </Alert>
          )}

          {loading && !data && (
            <div aria-busy="true" className="flex flex-col gap-6">
              <p role="status" className="sr-only">
                Загружаем задания…
              </p>
              <SummarySkeleton />
              <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_282px]">
                <Card className="rounded-xl border-border p-6 shadow-none">
                  <Skeleton className="h-6 w-40" />
                  <div className="mt-5 flex flex-col gap-3">
                    <Skeleton className="h-14 w-full" />
                    <Skeleton className="h-14 w-full" />
                    <Skeleton className="h-14 w-full" />
                  </div>
                </Card>
                <Card className="rounded-xl border-border p-6 shadow-none">
                  <Skeleton className="mx-auto h-36 w-36 rounded-full" />
                </Card>
              </div>
            </div>
          )}

          {!loading && loadError && !data && (
            <Card className="rounded-xl border-border p-6 shadow-none">
              <Alert variant="destructive" role="alert">
                <AlertCircle aria-hidden="true" className="h-4 w-4" />
                <AlertTitle>Не удалось загрузить задания</AlertTitle>
                <AlertDescription className="flex flex-col gap-3">
                  <p>{loadError}</p>
                  <Button type="button" variant="outline" size="sm" className="self-start" onClick={() => void load()}>
                    <RefreshCw aria-hidden="true" />
                    Повторить загрузку
                  </Button>
                </AlertDescription>
              </Alert>
            </Card>
          )}

          {data && (
            <>
              <SummaryCards dashboard={data.dashboard} courseCount={courses.length} />

              <div className="mt-6 grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_282px]">
                <Card className="overflow-hidden rounded-xl border-border shadow-none">
                  <div className="flex items-center justify-between gap-3 px-4 pt-5 pb-3.5 sm:px-6">
                    <div>
                      <h2 className="flex items-center gap-2.5 text-base font-extrabold tracking-tight">
                        <span>{view === 'deadlines' ? 'Незавершённые задания' : 'Задания'}</span>
                        <Badge variant="secondary" className="rounded-md px-2 py-0.5 text-xs">
                          {tasks.length}
                        </Badge>
                      </h2>
                      <p className="mt-1 text-[11px] text-muted-foreground">Маленькие шаги. Большие результаты.</p>
                    </div>

                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label="Обновить задания"
                      disabled={loading}
                      onClick={() => void load(mode, false)}
                    >
                      <RefreshCw aria-hidden="true" className={cn('h-4 w-4', loading && 'animate-spin')} />
                    </Button>
                  </div>

                  {/* Вкладки фильтрации по статусу */}
                  <div
                    role="group"
                    aria-label="Фильтр по статусу"
                    className="mx-4 flex gap-4 overflow-x-auto border-b border-border sm:mx-6 sm:gap-5"
                  >
                    {(
                      [
                        ['all', 'Все'],
                        ['todo', STATUS_LABELS.todo],
                        ['in_progress', STATUS_LABELS.in_progress],
                        ['done', STATUS_LABELS.done],
                      ] as const
                    ).map(([key, label]) => (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setStatusFilter(key)}
                        className={cn(
                          '-mb-px inline-flex items-center gap-1.5 whitespace-nowrap border-b-2 py-2.5 text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-t-sm px-0.5',
                          statusFilter === key
                            ? 'border-primary font-bold text-primary'
                            : 'border-transparent text-muted-foreground hover:text-foreground',
                        )}
                      >
                        <span>{label}</span>
                        {key === 'all' && (
                          <span className="rounded bg-secondary px-1.5 py-0.5 text-[10px] font-bold text-secondary-foreground">
                            {tasks.length}
                          </span>
                        )}
                      </button>
                    ))}
                  </div>

                  {/* Поиск и фильтр курса с видимым кольцом фокуса */}
                  <div className="mx-4 my-4 flex flex-col gap-2.5 sm:mx-6 sm:flex-row">
                    <div className="flex min-w-0 flex-1 items-center gap-2 rounded-lg border border-input bg-card px-3 py-2 focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-1">
                      <Search aria-hidden="true" className="h-4 w-4 shrink-0 text-muted-foreground" />
                      <Label htmlFor="task-search" className="sr-only">
                        Поиск задания
                      </Label>
                      <input
                        id="task-search"
                        type="search"
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                        placeholder="Найти задание…"
                        className="w-full border-0 bg-transparent text-xs text-foreground placeholder:text-muted-foreground focus:outline-none"
                      />
                    </div>

                    <div className="flex items-center gap-1.5 rounded-lg border border-input bg-card px-3 py-2 focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-1 sm:w-48">
                      <BookOpen aria-hidden="true" className="h-4 w-4 shrink-0 text-muted-foreground" />
                      <Label htmlFor="course-filter" className="sr-only">
                        Дисциплина
                      </Label>
                      <select
                        id="course-filter"
                        aria-label="Дисциплина"
                        value={courseFilter}
                        onChange={(event) => setCourseFilter(event.target.value)}
                        className="w-full cursor-pointer appearance-none border-0 bg-transparent text-xs font-semibold text-muted-foreground focus:outline-none"
                      >
                        <option value="all">Все курсы</option>
                        {courses.map((course) => (
                          <option key={course} value={course}>
                            {course}
                          </option>
                        ))}
                      </select>
                      <ChevronDown aria-hidden="true" className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                    </div>
                  </div>

                  <div className="hidden grid-cols-[minmax(0,1fr)_136px_138px] gap-3 border-y border-border/80 bg-[#fafafd] px-6 py-2.5 text-[10px] font-bold tracking-wider text-muted-foreground sm:grid">
                    <span>ЗАДАНИЕ</span>
                    <span>ДЕДЛАЙН</span>
                    <span>СТАТУС</span>
                  </div>

                  {filteredTasks.length > 0 ? (
                    <ul aria-label="Учебные задания" className="m-0 list-none p-0">
                      {filteredTasks.map((task) => (
                        <TaskItem
                          key={task.id}
                          task={task}
                          courseTone={toneForCourse(task.course)}
                          highlighted={task.id === highlightId}
                          busy={busyTaskId === task.id}
                          onStatusChange={handleStatusChange}
                          onMoveDeadline={setDeadlineTask}
                        />
                      ))}
                    </ul>
                  ) : (
                    <div className="flex flex-col items-center gap-3 px-6 py-12 text-center">
                      <span className="grid h-14 w-14 place-items-center rounded-2xl bg-secondary text-primary">
                        <BookOpen aria-hidden="true" className="h-7 w-7" />
                      </span>
                      <h3 className="text-base font-extrabold">
                        {tasks.length > 0 ? 'Ничего не найдено' : 'Начнём с первого задания'}
                      </h3>
                      <p className="max-w-sm text-xs text-muted-foreground">
                        {tasks.length > 0
                          ? 'Попробуйте изменить поисковый запрос или выбранные фильтры.'
                          : 'Добавьте задание — и здесь появятся сроки сдачи и прогресс семестра.'}
                      </p>
                      {tasks.length === 0 && (
                        <Button type="button" variant="secondary" onClick={() => setCreateOpen(true)}>
                          <Plus aria-hidden="true" />
                          Добавить первое задание
                        </Button>
                      )}
                    </div>
                  )}

                  <div className="flex items-center justify-between px-4 py-3.5 text-[11px] text-muted-foreground sm:px-6">
                    <span>
                      Показано {filteredTasks.length} из {tasks.length} заданий
                    </span>
                    <span className="hidden items-center gap-1.5 sm:inline-flex">
                      <RefreshCw aria-hidden="true" className="h-3 w-3" />
                      Дедлайны по времени Москвы
                    </span>
                  </div>
                </Card>

                <RightSidebar dashboard={data.dashboard} tasks={tasks} />
              </div>

              <footer className="mt-7 flex items-center justify-between text-[11px] text-muted-foreground">
                <button
                  type="button"
                  onClick={() => setHistoryOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded px-1 py-0.5 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <Code2 aria-hidden="true" className="h-3.5 w-3.5" />
                  История MCP
                </button>
                <span>Study Space · shadcn/ui + MCP study_tracker</span>
              </footer>
            </>
          )}
        </div>
      </main>

      {toast && (
        <div
          role="status"
          className="fixed bottom-6 left-1/2 z-40 flex max-w-[90vw] -translate-x-1/2 items-center gap-2.5 rounded-xl bg-[#25283c] px-5 py-3 text-xs font-semibold text-[#f1f1f8] shadow-xl sm:text-[13px]"
        >
          <CheckCheck aria-hidden="true" className="h-4 w-4 shrink-0 text-[#a8dfc4]" />
          <span>{toast}</span>
        </div>
      )}

      <CreateTaskDialog
        open={createOpen}
        mode={mode}
        courses={courses}
        onOpenChange={setCreateOpen}
        onSubmit={handleCreate}
      />

      <DeadlineDialog
        task={deadlineTask}
        mode={mode}
        onOpenChange={(open) => !open && setDeadlineTask(null)}
        onSave={handleDeadlineSave}
      />

      <HistoryDialog
        open={historyOpen}
        mode={mode}
        history={data?.history ?? []}
        onOpenChange={setHistoryOpen}
      />
    </div>
  );
}
