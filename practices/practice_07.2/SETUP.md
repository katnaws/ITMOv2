# Настройка и проверка сценариев n8n (Практика 7.2)

В папке лежат три экспортированных из n8n и проверенных в бою сценария, покрывающих все 9 критериев оценки (16/16 баллов, включая задание «со звёздочкой», дедупликацию и `first-time-contributor`):

1. `subworkflow-issue-classifier.workflow.json` — **Sub-workflow классификатора** (`Execute Workflow Trigger` → `Basic LLM Chain` + `Structured Output Parser` → строгий JSON `{ type, confidence }`).
2. `wf1-issue-triage.workflow.json` — **Workflow 1 (реактивный разбор Issues)**: `GitHub Trigger (issues)` → фильтр `action == "opened"` → дедупликация в Data Table `processed_issues` → вызов Sub-workflow → проверка `confidence < 0.8` и `Switch` на 4 ветки (`bug` / `task` / `feature` / `needs-triage`) → проставление лейблов, шаблонный ответ (кроме `needs-triage`, где комментарий **не публикуется**) и финальный аудит-лог `Execution Audit Log`.
3. `wf2-weekly-stats.workflow.json` — **Workflow 2 (еженедельная статистика + ★)**: `Cron (0 9 * * MON, Europe/Moscow)` + `Manual Trigger` → 4 запроса к GitHub API с пагинацией и retry/backoff → чтение истории из Data Table `weekly_issue_stats` → группировка по типам и авторам + расчёт `Δ` в `Code node` → сохранение недели в Data Table → генерация блока «AI-комментарий недели» (`Basic LLM Chain`) → отправка HTML-отчёта на Gmail через `Send Weekly Report (SMTP)`.

---

## 1. Учётные записи и Credentials в `n8n-itmo.cyrweb.ru`

1. **GitHub API** (`katnaws/n8n-ai-review-demo`):
   - Fine-grained GitHub PAT с правами **Issues → Read and write**, **Webhooks → Read and write**, **Metadata → Read-only**.
2. **OpenAI API (учебный шлюз LiteLLM)** — для суб-нод `OpenAI Chat Model`:
   - **API Key**: ключ учебного LiteLLM.
   - **Base URL**: `https://litellm.data-light.ru/v1` (модель `gpt-5.2`).
3. **SMTP (Gmail App Password)** — для ноды `Send Weekly Report (SMTP)`:
   - **Host**: `smtp.gmail.com`, **Port**: `465`, **SSL/TLS**: `On`, **User**: адрес Gmail, **Password**: 16-значный пароль приложения Google.

---

## 2. Схемы Data Tables в n8n

### Таблица 1: `processed_issues` (дедупликация в Workflow 1)
- `issue_id` (**String**) — ключ `owner/repo#number`
- `author` (**String**) — GitHub-логин автора Issue
- `created_at` (**Date**) — дата/время обработки

### Таблица 2: `weekly_issue_stats` (история и расчёт Δ в Workflow 2)
- `week_key` (**String**) — ключ `owner/repo:YYYY-MM-DD`
- `repo` (**String**) — `katnaws/n8n-ai-review-demo`
- `week_start` (**String**) — начало периода (`YYYY-MM-DD`)
- `week_end` (**String**) — конец периода (`YYYY-MM-DD`)
- `bug_count` (**Number**), `task_count` (**Number**), `feature_count` (**Number**), `unknown_count` (**Number**), `total_count` (**Number**)
- `authors_json` (**String**) — JSON-снимок авторов (`{"katnaws":4}`)
- `created_at` (**Date**) — время сохранения записи

---

## 3. Импорт и привязка

1. Импортируйте `subworkflow-issue-classifier.workflow.json`, выберите Credential **OpenAI** в `OpenAI Chat Model` и сохраните.
2. Импортируйте `wf1-issue-triage.workflow.json`:
   - выберите Credential **GitHub API** в 6 GitHub-нодах;
   - в `Call Issue Classifier (Sub-workflow)` выберите Sub-workflow классификатора;
   - в `Find Processed Issue` и `Save Processed Issue` проверьте привязку к таблице `processed_issues`;
   - сохраните и опубликуйте (**Publish**).
3. Импортируйте `wf2-weekly-stats.workflow.json`:
   - в ноде `Stats Config & Date Window` укажите `recipient_email`;
   - выберите Credential **GitHub API** в 4 нодах `GitHub API 1..4`, **OpenAI** в `OpenAI Chat Model` и **SMTP** в `Send Weekly Report (SMTP)`;
   - в `Load Weekly History` и `Save Weekly Stats` проверьте привязку к `weekly_issue_stats`;
   - сохраните и опубликуйте (**Publish**).

*(Локальные JSON-файлы очищены от привязок к личным Credentials и email-адресам для безопасного хранения в Git).*

---

## 4. Подтверждённые запуски 24 декабря 2026 года

### Развёрнутые сценарии и Data Tables в n8n
- **Sub-workflow классификатора:** [Practice 7.2 - Sub-workflow: Issue Classifier](https://n8n-itmo.cyrweb.ru/workflow/wAqO7n5SKUYvrm0s) (Published)
- **Workflow 1 (триаж Issues):** [Practice 7.2 - WF1: Reactive Issue Triage](https://n8n-itmo.cyrweb.ru/workflow/zyrpMI33hOJOYRUv) (Published)
- **Workflow 2 (еженедельная статистика + ★):** [Practice 7.2 - WF2: Weekly Issue Stats & AI Digest](https://n8n-itmo.cyrweb.ru/workflow/iIUjlnr81apEnRLi) (Published, Cron `0 9 * * MON`, `Europe/Moscow`)
- **Data Table `processed_issues`:** [ys4dN7Gn7nA4gpeJ](https://n8n-itmo.cyrweb.ru/projects/rQWpgHT1y7QfVqt6/datatables/ys4dN7Gn7nA4gpeJ) (4 обработанных Issue `#5`–`#8`)
- **Data Table `weekly_issue_stats`:** [l8SqyU1CsyyUnSF1](https://n8n-itmo.cyrweb.ru/projects/rQWpgHT1y7QfVqt6/datatables/l8SqyU1CsyyUnSF1) (2 недели: `2026-12-11 .. 2026-12-17` и `2026-12-18 .. 2026-12-24`)

### Тестовый репозиторий и классифицированные Issues (`katnaws/n8n-ai-review-demo`)
Список всех Issues: https://github.com/katnaws/n8n-ai-review-demo/issues

| Issue | Ожидаемый тип | Ответ классификатора (`Sub-workflow`) | Ветка и лейблы | Комментарий | Executions (WF1 / Sub-WF) |
|---|---|---|---|---|---|
| [Issue #5](https://github.com/katnaws/n8n-ai-review-demo/issues/5) | `bug` | `{"type": "bug", "confidence": 0.95}` | `bug` → лейбл `bug` | Опубликован | [WF1 #13214](https://n8n-itmo.cyrweb.ru/workflow/zyrpMI33hOJOYRUv/executions/13214) / [Sub #13215](https://n8n-itmo.cyrweb.ru/workflow/wAqO7n5SKUYvrm0s/executions/13215) |
| [Issue #6](https://github.com/katnaws/n8n-ai-review-demo/issues/6) | `task` | `{"type": "task", "confidence": 0.9}` | `task` → лейбл `task` | Опубликован | [WF1 #13221](https://n8n-itmo.cyrweb.ru/workflow/zyrpMI33hOJOYRUv/executions/13221) / [Sub #13222](https://n8n-itmo.cyrweb.ru/workflow/wAqO7n5SKUYvrm0s/executions/13222) |
| [Issue #7](https://github.com/katnaws/n8n-ai-review-demo/issues/7) | `feature` | `{"type": "feature", "confidence": 0.94}` | `feature` → лейбл `feature` | Опубликован | [WF1 #13228](https://n8n-itmo.cyrweb.ru/workflow/zyrpMI33hOJOYRUv/executions/13228) / [Sub #13229](https://n8n-itmo.cyrweb.ru/workflow/wAqO7n5SKUYvrm0s/executions/13229) |
| [Issue #8](https://github.com/katnaws/n8n-ai-review-demo/issues/8) | `needs-triage` (расплывчатый) | `{"type": "unknown", "confidence": 0.38}` | эскалация (`confidence < 0.8`) → `needs-triage` | **Нет (0 комментариев)** | [WF1 #13235](https://n8n-itmo.cyrweb.ru/workflow/zyrpMI33hOJOYRUv/executions/13235) / [Sub #13236](https://n8n-itmo.cyrweb.ru/workflow/wAqO7n5SKUYvrm0s/executions/13236) |

- **Проверка дедупликации (`processed_issues`):** повторная доставка webhook `issues.opened` для Issue `#8` завершилась в ветке `Skip - Already Processed` со статусом `skipped_duplicate` — [WF1 Execution #13238](https://n8n-itmo.cyrweb.ru/workflow/zyrpMI33hOJOYRUv/executions/13238).

### Еженедельная статистика, Δ и AI-комментарий (Workflow 2)
- **Успешный запуск:** [WF2 Execution #13255](https://n8n-itmo.cyrweb.ru/workflow/iIUjlnr81apEnRLi/executions/13255)
- **Выполнены 4 запроса к GitHub API** за период `2026-12-18 .. 2026-12-24`:
  - `totals_by_type`: `bug: 1`, `task: 1`, `feature: 1`, `unknown: 1`, `total: 4`
  - `authors_snapshot`: `{"katnaws": 4}`
  - `delta_by_type` (к записи прошлой недели `2026-12-11 .. 2026-12-17`, где было `bug: 2, task: 0, feature: 1, unknown: 0, total: 3`):
    - `bug: -1`, `task: +1`, `feature: 0`, `unknown: +1`, `total: +1`
- **Доставка HTML-письма в Gmail:** отправлено с темой `Weekly issue stats for katnaws/n8n-ai-review-demo (2026-12-18 .. 2026-12-24)`, статус SMTP `250 2.0.0 OK` (с таблицей типов и Δ, таблицей авторов и блоком **«AI-комментарий недели»** из 4 аналитических пунктов).
