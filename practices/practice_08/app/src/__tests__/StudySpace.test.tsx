import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '@/App';
import type { StudyState, Task, TaskStatus } from '@/lib/api';

function buildTask(overrides: Partial<Task> & Pick<Task, 'id' | 'title' | 'course' | 'deadline'>): Task {
  const status: TaskStatus = overrides.status ?? 'todo';
  const daysLeft = overrides.days_left ?? 3;
  return {
    id: overrides.id,
    title: overrides.title,
    course: overrides.course,
    deadline: overrides.deadline,
    status,
    created_at: overrides.created_at ?? '2026-12-24T10:00:00+03:00',
    days_left: daysLeft,
    overdue: overrides.overdue ?? (daysLeft < 0 && status !== 'done'),
  };
}

function buildState(tasks: Task[], mode = 'demo'): StudyState {
  const sorted = [...tasks].sort((a, b) => a.deadline.localeCompare(b.deadline) || a.id - b.id);
  const byStatus: Record<TaskStatus, number> = {
    todo: sorted.filter((t) => t.status === 'todo').length,
    in_progress: sorted.filter((t) => t.status === 'in_progress').length,
    done: sorted.filter((t) => t.status === 'done').length,
  };
  const active = sorted.filter((t) => t.status !== 'done');
  return {
    mode,
    tasks: sorted,
    history: [
      {
        time: '2026-12-24T10:05:00+03:00',
        mode,
        tool: 'study_dashboard',
        arguments: {},
        result: { content: [{ type: 'text', text: '{"total":' + sorted.length + '}' }] },
      },
    ],
    dashboard: {
      as_of: '2026-12-24',
      timezone: 'Europe/Moscow',
      total: sorted.length,
      by_status: byStatus,
      progress_percent: sorted.length ? Math.round((1000 * byStatus.done) / sorted.length) / 10 : 0,
      overdue: active.filter((t) => t.overdue),
      due_soon: active.filter((t) => t.days_left >= 0 && t.days_left <= 7),
      next_task: active[0] ?? null,
    },
  };
}

function jsonResponse(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function mcpResponse(payload: unknown, isError = false, status = 200): Response {
  return jsonResponse(
    {
      content: [{ type: 'text', text: typeof payload === 'string' ? payload : JSON.stringify(payload) }],
      ...(isError ? { isError: true } : {}),
    },
    status,
  );
}

describe('Study Space (Практики 4–5 → Практика 8) — клиентские тесты интерфейса', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    window.history.replaceState({}, '', '/?mode=demo');
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  // --- Критерий 10: Состояния интерфейса (загрузка, пустые данные, ошибка и повтор) ---

  it('показывает состояние загрузки и скелетоны во время ожидания сервера и затем рендерит задания', async () => {
    let resolveState!: (value: Response) => void;
    const delayed = new Promise<Response>((resolve) => {
      resolveState = resolve;
    });

    globalThis.fetch = vi.fn(() => delayed);

    render(<App />);
    expect(screen.getAllByText('Загружаем задания…').length).toBeGreaterThan(0);

    resolveState(
      jsonResponse(
        buildState([
          buildTask({
            id: 1,
            title: 'Изучить дизайн-систему shadcn/ui',
            course: 'Технологии ИИ',
            deadline: '2026-12-27',
          }),
        ]),
      ),
    );

    expect(await screen.findByRole('heading', { name: 'Изучить дизайн-систему shadcn/ui' })).toBeInTheDocument();
  });

  it('отображает пустое состояние «Начнём с первого задания» и открывает диалог с фокусом в поле названия', async () => {
    const user = userEvent.setup();
    globalThis.fetch = vi.fn(async () => jsonResponse(buildState([])));

    render(<App />);

    expect(await screen.findByRole('heading', { name: 'Начнём с первого задания' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Добавить первое задание/i }));

    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByLabelText('Название задания')).toHaveFocus();
  });

  it('показывает ошибку первичной загрузки и успешно повторяет запрос по кнопке «Повторить загрузку»', async () => {
    const user = userEvent.setup();
    let attempts = 0;
    globalThis.fetch = vi.fn(async () => {
      attempts += 1;
      if (attempts === 1) {
        return jsonResponse({ error: 'MCP server unavailable' }, 502);
      }
      return jsonResponse(
        buildState([
          buildTask({ id: 1, title: 'Задача после восстановления связи', course: 'Базы данных', deadline: '2026-12-28' }),
        ]),
      );
    });

    render(<App />);

    expect(await screen.findByText('Не удалось загрузить задания')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Повторить загрузку/i }));

    expect(await screen.findByRole('heading', { name: 'Задача после восстановления связи' })).toBeInTheDocument();
    expect(attempts).toBe(2);
  });

  it('при ошибке сервера (HTTP 502) не закрывает диалог, сохраняет введённый текст и позволяет повторить отправку', async () => {
    const user = userEvent.setup();
    const tasks: Task[] = [];
    let addAttempts = 0;

    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.startsWith('/api/state')) {
        return jsonResponse(buildState(tasks));
      }
      if (url.startsWith('/api/tools/add_task')) {
        addAttempts += 1;
        if (addAttempts === 1) {
          return jsonResponse({ error: 'SQLite lock timeout' }, 502);
        }
        const created = buildTask({
          id: 10,
          title: 'Подготовить защиту практики 8',
          course: 'Технологии ИИ',
          deadline: '2026-12-29',
        });
        tasks.push(created);
        return mcpResponse(created);
      }
      throw new Error(`Unexpected URL: ${url}`);
    });

    render(<App />);
    await screen.findByRole('heading', { name: 'Начнём с первого задания' });
    await user.click(screen.getByRole('button', { name: /Добавить задание/i }));

    const titleInput = screen.getByLabelText('Название задания');
    const courseInput = screen.getByLabelText('Курс');
    const deadlineInput = screen.getByLabelText('Дедлайн');

    await user.type(titleInput, 'Подготовить защиту практики 8');
    await user.type(courseInput, 'Технологии ИИ');
    await user.clear(deadlineInput);
    await user.type(deadlineInput, '2026-12-29');
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: /Добавить задание/i }));

    // Диалог остаётся открыт, точная введённая строка сохранена в полях
    expect(await screen.findByText('Не удалось сохранить задание')).toBeInTheDocument();
    expect(titleInput).toHaveValue('Подготовить защиту практики 8');
    expect(courseInput).toHaveValue('Технологии ИИ');

    // Повторная отправка закрывает диалог и добавляет запись в таблицу
    await user.click(screen.getByRole('button', { name: /Повторить отправку/i }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(await screen.findByRole('heading', { name: 'Подготовить защиту практики 8' })).toBeInTheDocument();
    expect(addAttempts).toBe(2);
  });

  // --- Критерий 9: Валидация форм (обязательные поля, пробелы, некорректная дата) ---

  it('отклоняет пустые поля и строку из пробелов без вызова API и помечает поля aria-invalid', async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn(async () => jsonResponse(buildState([])));
    globalThis.fetch = fetchMock;

    render(<App />);
    await screen.findByRole('heading', { name: 'Начнём с первого задания' });
    await user.click(screen.getByRole('button', { name: /Добавить задание/i }));

    const dialog = screen.getByRole('dialog');
    const titleInput = within(dialog).getByLabelText('Название задания');
    await user.type(titleInput, '    ');
    await user.click(within(dialog).getByRole('button', { name: /Добавить задание/i }));

    expect(within(dialog).getByText('Введите название задания (строка из пробелов не подходит)')).toBeInTheDocument();
    expect(within(dialog).getByText('Укажите учебную дисциплину')).toBeInTheDocument();
    expect(titleInput).toHaveAttribute('aria-invalid', 'true');
    expect(titleInput).toHaveFocus();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('проверяет корректность календарной даты (несуществующий день 2026-02-30)', async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn(async () => jsonResponse(buildState([])));
    globalThis.fetch = fetchMock;

    render(<App />);
    await screen.findByRole('heading', { name: 'Начнём с первого задания' });
    await user.click(screen.getByRole('button', { name: /Добавить задание/i }));

    const dialog = screen.getByRole('dialog');
    await user.type(within(dialog).getByLabelText('Название задания'), 'Проверить валидацию даты');
    await user.type(within(dialog).getByLabelText('Курс'), 'Математика');
    const deadlineInput = within(dialog).getByLabelText('Дедлайн');
    await user.clear(deadlineInput);
    await user.type(deadlineInput, '2026-02-30');
    await user.click(within(dialog).getByRole('button', { name: /Добавить задание/i }));

    expect(within(dialog).getByText(/Укажите корректную дату в формате ГГГГ-ММ-ДД/i)).toBeInTheDocument();
    expect(deadlineInput).toHaveAttribute('aria-invalid', 'true');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  // --- Критерий 7: Защита от случайной повторной отправки во время ожидания ---

  it('блокирует повторную отправку при двойном клике и повторном Enter во время ожидания ответа', async () => {
    const user = userEvent.setup();
    const tasks: Task[] = [];
    let resolveAdd!: (value: Response) => void;
    let postCalls = 0;

    globalThis.fetch = vi.fn((input: RequestInfo | URL) => {
      const url = String(input);
      if (url.startsWith('/api/state')) {
        return Promise.resolve(jsonResponse(buildState(tasks)));
      }
      if (url.startsWith('/api/tools/add_task')) {
        postCalls += 1;
        return new Promise<Response>((resolve) => {
          resolveAdd = resolve;
        });
      }
      throw new Error(`Unexpected URL: ${url}`);
    });

    render(<App />);
    await screen.findByRole('heading', { name: 'Начнём с первого задания' });
    await user.click(screen.getByRole('button', { name: /Добавить задание/i }));

    const dialog = screen.getByRole('dialog');
    await user.type(within(dialog).getByLabelText('Название задания'), 'Тест защиты от дублей');
    await user.type(within(dialog).getByLabelText('Курс'), 'Технологии ИИ');
    const deadlineInput = within(dialog).getByLabelText('Дедлайн');
    await user.clear(deadlineInput);
    await user.type(deadlineInput, '2026-12-30');

    const submitButton = within(dialog).getByRole('button', { name: /Добавить задание/i });
    const form = within(dialog).getByRole('form', { name: 'Новое учебное задание' });

    await user.dblClick(submitButton);
    fireEvent.submit(form);

    expect(within(dialog).getByRole('button', { name: /Сохраняем…/i })).toBeDisabled();
    expect(postCalls).toBe(1);

    const created = buildTask({
      id: 1,
      title: 'Тест защиты от дублей',
      course: 'Технологии ИИ',
      deadline: '2026-12-30',
    });
    tasks.push(created);
    resolveAdd(mcpResponse(created));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(postCalls).toBe(1);
  });

  // --- Критерий 8: Компоненты, фильтры, поиск, вкладки и диалоги ---

  it('фильтрует задания по поиску, вкладкам статуса и курсу, открывает и закрывает диалог истории MCP', async () => {
    const user = userEvent.setup();
    const t1 = buildTask({ id: 1, title: 'Изучить протокол MCP', course: 'Технологии ИИ', deadline: '2026-12-20', status: 'done' });
    const t2 = buildTask({ id: 2, title: 'Решить интегралы', course: 'Математика', deadline: '2026-12-26', status: 'todo' });

    globalThis.fetch = vi.fn(async () => jsonResponse(buildState([t1, t2])));

    render(<App />);
    expect(await screen.findByRole('heading', { name: 'Изучить протокол MCP' })).toBeInTheDocument();

    // Поиск по тексту
    await user.type(screen.getByLabelText('Поиск задания'), 'интеграл');
    expect(screen.queryByRole('heading', { name: 'Изучить протокол MCP' })).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Решить интегралы' })).toBeInTheDocument();
    await user.clear(screen.getByLabelText('Поиск задания'));

    // Вкладка статуса «Готово»
    await user.click(within(screen.getByRole('group', { name: 'Фильтр по статусу' })).getByRole('button', { name: 'Готово' }));
    expect(screen.queryByRole('heading', { name: 'Решить интегралы' })).not.toBeInTheDocument();
    await user.click(within(screen.getByRole('group', { name: 'Фильтр по статусу' })).getByRole('button', { name: /^Все/ }));

    // Открытие и закрытие модалки «История MCP-вызовов» по Escape
    await user.click(screen.getByRole('button', { name: 'История MCP-вызовов' }));
    expect(screen.getByRole('dialog', { name: 'История MCP-вызовов' })).toBeInTheDocument();
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('открывает и закрывает диалог «Перенос дедлайна» (Отмена, Escape) и сохраняет новый срок', async () => {
    const user = userEvent.setup();
    let currentTask = buildTask({
      id: 5,
      title: 'Сдать лабораторную по индексам',
      course: 'Базы данных',
      deadline: '2026-12-25',
      days_left: 1,
    });

    globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.startsWith('/api/state')) {
        return jsonResponse(buildState([currentTask]));
      }
      if (url.startsWith('/api/tools/update_task_deadline')) {
        const body = JSON.parse(String(init?.body ?? '{}')) as { task_id: number; deadline: string };
        currentTask = { ...currentTask, deadline: body.deadline, days_left: 6 };
        return mcpResponse(currentTask);
      }
      throw new Error(`Unexpected URL: ${url}`);
    });

    render(<App />);
    expect(await screen.findByRole('heading', { name: 'Сдать лабораторную по индексам' })).toBeInTheDocument();

    // Закрытие по кнопке «Отмена»
    await user.click(screen.getByRole('button', { name: 'Перенести срок задания «Сдать лабораторную по индексам»' }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Отмена' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

    // Закрытие клавишей Escape
    await user.click(screen.getByRole('button', { name: 'Перенести срок задания «Сдать лабораторную по индексам»' }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

    // Валидация неизменённой даты и сохранение новой
    await user.click(screen.getByRole('button', { name: 'Перенести срок задания «Сдать лабораторную по индексам»' }));
    await user.click(screen.getByRole('button', { name: /Сохранить срок/i }));
    expect(screen.getByText('Новая дата совпадает с текущим сроком')).toBeInTheDocument();

    const dateInput = screen.getByLabelText('Новая дата сдачи');
    await user.clear(dateInput);
    await user.type(dateInput, '2026-12-30');
    await user.click(screen.getByRole('button', { name: /Сохранить срок/i }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(await screen.findByText(/перенесён на 30\.12\.2026/i)).toBeInTheDocument();
  });

  // --- Критерий 11: Полный пользовательский сценарий от действия до видимого результата ---

  it('проходит полный пользовательский сценарий: создание задания в диалоге с клавиатуры и выполнение через чекбокс', async () => {
    const user = userEvent.setup();
    const tasks: Task[] = [
      buildTask({
        id: 1,
        title: 'Настроить сценарии n8n',
        course: 'Технологии ИИ',
        deadline: '2026-12-22',
        status: 'done',
        days_left: -2,
        overdue: false,
      }),
    ];

    globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.startsWith('/api/state')) {
        return jsonResponse(buildState(tasks));
      }
      if (url.startsWith('/api/tools/add_task')) {
        const body = JSON.parse(String(init?.body ?? '{}')) as { title: string; course: string; deadline: string };
        const created = buildTask({
          id: 2,
          title: body.title,
          course: body.course,
          deadline: body.deadline,
          status: 'todo',
          days_left: 4,
        });
        tasks.push(created);
        return mcpResponse(created);
      }
      if (url.startsWith('/api/tools/update_task_status')) {
        const body = JSON.parse(String(init?.body ?? '{}')) as { task_id: number; status: TaskStatus };
        const target = tasks.find((t) => t.id === body.task_id)!;
        target.status = body.status;
        target.overdue = false;
        return mcpResponse(target);
      }
      throw new Error(`Unexpected URL: ${url}`);
    });

    render(<App />);
    expect(await screen.findByRole('heading', { name: 'Настроить сценарии n8n' })).toBeInTheDocument();
    expect(screen.getByTestId('kpi-Всего заданий')).toHaveTextContent('1');
    expect(screen.getByTestId('kpi-progress')).toHaveTextContent('100%');

    // Открываем диалог «Новое задание», заполняем с клавиатуры и отправляем по Enter
    await user.click(screen.getByRole('button', { name: /Добавить задание/i }));
    const dialog = screen.getByRole('dialog');
    const titleInput = within(dialog).getByLabelText('Название задания');
    expect(titleInput).toHaveFocus();

    await user.keyboard('Защитить фронтенд практики 8');
    await user.tab();
    await user.keyboard('Технологии ИИ');
    await user.tab();
    await user.clear(within(dialog).getByLabelText('Дедлайн'));
    await user.keyboard('2026-12-28{Enter}');

    // Диалог закрылся, задание появилось в таблице с бейджем «Новое», сводка и кольцо обновились
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    const createdCard = await screen.findByTestId('task-2');
    expect(within(createdCard).getByRole('heading', { name: 'Защитить фронтенд практики 8' })).toBeInTheDocument();
    expect(within(createdCard).getByText('Новое')).toBeInTheDocument();
    expect(screen.getByTestId('kpi-Всего заданий')).toHaveTextContent('2');
    expect(screen.getByTestId('kpi-progress')).toHaveTextContent('50%');

    // Отмечаем новое задание выполненным через чекбокс строки — кольцо прогресса становится 100%
    await user.click(screen.getByRole('button', { name: 'Выполнить: Защитить фронтенд практики 8' }));
    await waitFor(() => {
      expect(screen.getByTestId('kpi-progress')).toHaveTextContent('100%');
    });
  });
});
