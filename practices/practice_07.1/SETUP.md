# Настройка AI-ревью в n8n

## Учётные записи и тестовый репозиторий

1. Войдите в [учебный n8n](https://n8n-itmo.cyrweb.ru/). При первой регистрации используйте ссылку со слайда 7 в `presentation.pdf`.
2. Выберите репозиторий GitHub, в котором у вас есть права администратора. Для практики подойдёт отдельный репозиторий с README и небольшим исходным файлом. Diff и описание PR передаются выбранному провайдеру модели.
3. Создайте [fine-grained GitHub PAT](https://github.com/settings/personal-access-tokens/new) для этого репозитория. Дайте **Webhooks → Read and write** для регистрации хука, **Pull requests → Read and write** для ревью и **Issues → Read and write** для сводного комментария при отказе inline. В n8n создайте Credential типа **GitHub API**. Укажите GitHub-логин и токен. Для github.com оставьте сервер `https://api.github.com`.
4. Для учебного [LiteLLM](https://litellm.data-light.ru/) используйте ключ, выданный преподавателем. В n8n сохраните его в Credential типа **Bearer Auth**. Проверьте два доступных ключу ID моделей в консоли провайдера.

## Импорт и привязка

1. Создайте workflow в n8n и через меню **⋯ → Import from File** загрузите `ai-review.workflow.json`.
2. В **GitHub Trigger** укажите владельца и имя репозитория и выберите Credential **GitHub API**. Выберите тот же Credential в **GitHub - fetch PR** и **GitHub - publish review or comment**. В **VseLLM - generate review** выберите отдельный Credential **Bearer Auth**. Эта нода использует адрес LiteLLM из **Review settings**.
3. В **Review settings** установите `primary_model` и `secondary_model`. В экспорте указаны `gpt-5.2` и `gpt-5`, проверенные через учебный шлюз. Адрес API — `https://litellm.data-light.ru/v1/chat/completions`. При необходимости подставьте ID моделей, доступных вашему ключу. Обе модели вызываются через OpenAI-совместимый `llm_url`.
4. Создайте в том же проекте **Data Table** с именем `ai_reviews`. Добавьте колонки `pr_id` (**String**), `model` (**String**) и `reviewed_at` (**Date**). В **Find reviewed PR** и **Save reviewed PR** проверьте, что выбрана эта таблица. Если версия n8n требует явной привязки, выберите её из списка в обеих нодах.
5. Сохраните и опубликуйте сценарий. Во вкладке GitHub **Settings → Webhooks** проверьте появление хука на **Pull requests** и **Issue comments**.

`pr_id` имеет вид `ID_репозитория:номер_PR`. Этот ключ совпадает и при открытии PR, и при получении комментария к нему. Если запись найдена, результат **Skip - already reviewed** содержит `status: skipped`. Запись создаётся после ответа GitHub об успешной публикации. Для восстановления после сбоя сохранения повторите ноду записи с данными успешной публикации.

## Контрольные запуски

1. До публикации workflow откройте **PR A** с небольшими изменениями. Для проверки inline сделайте изменения в двух участках файла, разделённых как минимум десятью неизменёнными строками, и добавьте по строке в каждом участке.
2. Опубликуйте workflow и отправьте в **Conversation** PR A комментарий `/make_other_ai_review`. Сохраните ссылку на результат второй модели в **Conversation** и снимок inline по строкам в **Files changed**. В **Executions** откройте успешный запуск и на выходе **Handle API result** найдите `model`, `inline_count` и `url`.
3. В PR A отправьте `/make_ai_review`. Откройте свежий запуск в **Executions** и снимите выход **Skip - already reviewed**. Число комментариев ассистента в PR должно остаться прежним.
4. После публикации workflow откройте **PR B**. Событие `pull_request.opened` должно запустить основную модель. Сохраните ссылку на её результат. Если требуется отдельно показать, что команда `/make_ai_review` запускает новый обзор, подготовьте ещё один PR до публикации workflow и примените команду к нему после публикации.
5. Откройте **Data Tables → ai_reviews** и сохраните снимок с ключами PR, моделями и временем. Обычный GitHub Issue и редактирование уже отправленной команды должны дать **Ignored**.

## Публикация и ошибки

- Один GitHub Review с событием `COMMENT` содержит сводку и inline-комментарии. GitHub получает `position` от первого заголовка `@@` в каждом файле. Для блока без добавленной строки и файла без `patch` сводка показывает ограничение охвата.
- Если GitHub явно отклонил inline или подходящих строк нет, workflow публикует один Issue comment в PR. Успешный fallback записывает `fallback_reason` и `inline_count: 0` в **Handle API result**.
- Запросы чтения GitHub и вызовы LLM повторяются с задержкой. Для rate limit используется `Retry-After` или время сброса лимита, когда оно указано в ответе. При сетевом сбое во время отправки комментария статус публикации может быть неизвестен. Проверьте **Conversation** перед повтором.
- Проверка и запись в Data Table выполняются в разные моменты. Дедупликация действует для PR с сохранённой записью. Два одновременных запуска могут проверить таблицу до появления записи. Для теста дождитесь завершения первого запуска перед повторной командой.

[GitHub Trigger и Credentials](https://docs.n8n.io/integrations/builtin/credentials/github/) · [Data Table](https://docs.n8n.io/integrations/builtin/core-nodes/n8n-nodes-base.datatable/) · [GitHub Create Review](https://docs.github.com/en/rest/pulls/reviews#create-a-review-for-a-pull-request) · [Подключение LiteLLM](https://docs.litellm.ai/docs/proxy/user_keys)

## Подтверждённые запуски (23–24 декабря 2026 года)

- [Workflow в n8n](https://n8n-itmo.cyrweb.ru/workflow/TUlRBvuhu6NW59Wh) опубликован для `katnaws/n8n-ai-review-demo`.
- **Критерий 1 (`/make_other_ai_review`, вторая модель):** команда вызвала `gpt-5`. [Комментарий в PR №1](https://github.com/katnaws/n8n-ai-review-demo/pull/1#issuecomment-7999000037) опубликован через fallback. [Execution 12033](https://n8n-itmo.cyrweb.ru/workflow/TUlRBvuhu6NW59Wh/executions/12033) содержит `status: published` и `model: gpt-5` (снимок: [01-execution-other-model-12033.png](evidence/01-execution-other-model-12033.png)).
- **Критерий 2 (Data Table `ai_reviews`):** [Data Table](https://n8n-itmo.cyrweb.ru/projects/rQWpgHT1y7QfVqt6/datatables/AdSm2TGIp0ZFxvrR) очищена от ранних отладочных записей `pending:` и содержит 4 подтверждённые записи (`1508847940:1` с `gpt-5` и `1508847940:2`, `1508847940:3`, `1508847940:4` с `gpt-5.2`; снимок после очистки: [05-data-table-clean.png](evidence/05-data-table-clean.png)).
- **Критерий 3 (дедупликация повторного `/make_ai_review`):** повторная команда `/make_ai_review` в PR №3 завершилась в **Skip - already reviewed**. [Execution 12057](https://n8n-itmo.cyrweb.ru/workflow/TUlRBvuhu6NW59Wh/executions/12057) содержит `status: skipped`, `pr_id: 1508847940:3` и `source: /make_ai_review` (снимок: [02-execution-skip-12057.jpg](evidence/02-execution-skip-12057.jpg)).
- **Критерий 4 (точечные комментарии к каждому блоку diff, ★):** открытие PR №3 вызвало `gpt-5.2`, а пустые черновые Pending reviews в репозитории очищены. [Опубликованный review](https://github.com/katnaws/n8n-ai-review-demo/pull/3#pullrequestreview-6482495338) содержит сводку и два inline-комментария на строках R6 и R21 файла `example.py` (снимок в PR: [03-inline-comments.jpg](evidence/03-inline-comments.jpg)). [Execution 12045](https://n8n-itmo.cyrweb.ru/workflow/TUlRBvuhu6NW59Wh/executions/12045) завершился успешно с `inline_count: 2`, `fallback_reason: null` (снимок: [06-execution-inline-12045.png](evidence/06-execution-inline-12045.png)).

Локальный JSON [ai-review.workflow.json](ai-review.workflow.json) содержит конфигурацию workflow без привязок к секретам. Для импорта потребуется выбрать Credentials заново.
