# Study Space — Frontend (Практика 8)

Клиентское приложение планировщика учебных задач **Study Space**, подключённое к реальному MCP-серверу `study_tracker` (SQLite) через HTTP-мост `../backend/server.py`.

## Стек и библиотека компонентов

- **React 19 + TypeScript + Vite 6**
- **Tailwind CSS 3** с централизованными дизайн-токенами темы в [`src/index.css`](src/index.css)
- **Библиотека компонентов:** **`shadcn/ui`** на базе доступных примитивов **Radix UI** (`@radix-ui/react-dialog`, `@radix-ui/react-label`, `@radix-ui/react-slot`), `class-variance-authority` (`cva`), `clsx`, `tailwind-merge` и иконок `lucide-react`. Готовые переиспользуемые компоненты расположены в [`src/components/ui/`](src/components/ui/):
  - `Button`, `Input`, `NativeSelect`, `Label`, `Card`, `Badge`, `Alert`, `Dialog`, `Skeleton`, `Progress`.
- **Тестирование:**
  - `Vitest` + `React Testing Library` + `@testing-library/user-event` (`src/__tests__/StudySpace.test.tsx`)
  - `Playwright Test` (`e2e/study-space.spec.ts`)

## Команды установки, запуска и тестирования

Все команды ниже можно выполнять из корня репозитория:

### 1. Установка зависимостей
```bash
npm --prefix practices/practice_08/app install
```

### 2. Сборка и запуск приложения с настоящим MCP backend (`study_tracker`)
```bash
npm --prefix practices/practice_08/app run build
python3 practices/practice_08/backend/server.py --port 8788
```
Откройте в браузере:
- Демо-база с примерами задач: `http://127.0.0.1:8788/?mode=demo`
- Постоянная рабочая база `study_tracker`: `http://127.0.0.1:8788/?mode=real`
- Чистая база для демонстрации пустого состояния и создания первой задачи: `http://127.0.0.1:8788/?mode=empty`

*(Для режима разработки с HMR в двух терминалах: `python3 practices/practice_08/backend/server.py --port 8788` и `npm --prefix practices/practice_08/app run dev` → `http://127.0.0.1:5178`).*

### 3. Запуск клиентских автотестов (Vitest + React Testing Library)
```bash
npm --prefix practices/practice_08/app test
```

### 4. Запуск браузерных E2E-тестов с реальным MCP сервером (Playwright Test)
```bash
npm --prefix practices/practice_08/app run test:e2e
```
