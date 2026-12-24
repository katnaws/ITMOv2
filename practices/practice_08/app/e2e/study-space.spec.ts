import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const evidenceDir = path.resolve(__dirname, '../../evidence');
const mockupPath = path.resolve(__dirname, '../../mockup/mockup-v2-refined.html');

test.describe('Study Space (Практики 4–5 → Практика 8) E2E с реальным MCP backend', () => {
  test.beforeEach(async ({ request }) => {
    await request.post('/api/reset-empty');
  });

  test('проходит полный пользовательский сценарий с реальной SQLite и сохраняет снимки всех состояний', async ({ page }) => {
    // 0. Снимок макета v2 в фирменном стиле Study Space
    await page.goto(`file://${mockupPath}`);
    await expect(page.getByRole('heading', { name: 'Всё по плану.' })).toBeVisible();
    await page.screenshot({ path: path.join(evidenceDir, '01-mockup-v2-prototype.png') });

    // 1. Состояние загрузки со скелетонами
    await page.route(
      '**/api/state?mode=empty',
      async (route) => {
        await new Promise((r) => setTimeout(r, 500));
        await route.continue();
      },
      { times: 1 },
    );

    const navPromise = page.goto('/?mode=empty');
    await expect(page.locator('[aria-busy="true"]')).toBeVisible();
    await page.screenshot({ path: path.join(evidenceDir, '02-state-loading.png') });
    await navPromise;

    // 2. Пустое состояние «Начнём с первого задания»
    await expect(page.getByRole('heading', { name: 'Начнём с первого задания' })).toBeVisible();
    await page.screenshot({ path: path.join(evidenceDir, '03-state-empty.png') });

    await page.getByRole('button', { name: 'Добавить первое задание' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await expect(dialog.getByLabel('Название задания')).toBeFocused();

    // 3. Валидация строки из пробелов
    await dialog.getByLabel('Название задания').fill('   ');
    await dialog.getByRole('button', { name: 'Добавить задание' }).click();
    await expect(dialog.getByText('Введите название задания (строка из пробелов не подходит)')).toBeVisible();

    // 4. Ошибка сервера 502 с сохранением введённого текста и повторной отправкой
    await page.route(
      '**/api/tools/add_task?mode=empty',
      async (route) => {
        await route.fulfill({
          status: 502,
          contentType: 'application/json',
          body: JSON.stringify({ error: 'Временный сбой MCP соединения' }),
        });
      },
      { times: 1 },
    );

    await dialog.getByLabel('Название задания').fill('Сдать практику 8 по фронтенду');
    await dialog.getByLabel('Курс').fill('Технологии ИИ');
    await dialog.getByLabel('Дедлайн').fill('2026-12-28');
    await dialog.getByLabel('Дедлайн').press('Enter');

    await expect(dialog.getByText('Не удалось сохранить задание')).toBeVisible();
    await expect(dialog.getByLabel('Название задания')).toHaveValue('Сдать практику 8 по фронтенду');
    await page.screenshot({ path: path.join(evidenceDir, '04-state-error-with-retry.png') });

    // Повторная отправка сохраняет задачу через реальный MCP сервер в SQLite
    await dialog.getByRole('button', { name: 'Повторить отправку' }).click();
    await expect(dialog).toBeHidden();

    await expect(page.getByTestId('kpi-Всего заданий')).toHaveText('1');
    await expect(page.getByRole('heading', { name: 'Сдать практику 8 по фронтенду' })).toBeVisible();
    await page.screenshot({ path: path.join(evidenceDir, '05-state-created-success.png') });

    // 5. Модальный диалог переноса дедлайна (открытие, Escape, сохранение)
    await page.getByRole('button', { name: 'Перенести срок задания «Сдать практику 8 по фронтенду»' }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.screenshot({ path: path.join(evidenceDir, '06-state-deadline-dialog.png') });
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toBeHidden();

    await page.getByRole('button', { name: 'Перенести срок задания «Сдать практику 8 по фронтенду»' }).click();
    await page.getByLabel('Новая дата сдачи').fill('2026-12-30');
    await page.getByRole('button', { name: 'Сохранить срок' }).click();
    await expect(page.getByText(/перенесён на 30\.12\.2026/)).toBeVisible();

    // 6. Перезагрузка страницы подтверждает сохранение в реальной SQLite через MCP
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Сдать практику 8 по фронтенду' })).toBeVisible();

    // 7. Отметка выполнения чекбоксом переводит кольцо прогресса в 100%
    await page.getByRole('button', { name: 'Выполнить: Сдать практику 8 по фронтенду' }).click();
    await expect(page.getByTestId('kpi-progress')).toHaveText('100%');
  });

  test('демо-пространство и мобильный вид 390px работают без горизонтального переполнения', async ({ page }) => {
    await page.goto('/?mode=demo');
    await expect(page.getByRole('heading', { name: 'Всё по плану.' })).toBeVisible();
    await expect(page.getByTestId('kpi-Всего заданий')).toHaveText('5');
    await page.screenshot({ path: path.join(evidenceDir, '07-state-demo-overview.png'), fullPage: true });

    await page.setViewportSize({ width: 390, height: 844 });
    const hasHorizontalOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(hasHorizontalOverflow).toBe(false);
    await page.screenshot({ path: path.join(evidenceDir, '08-state-mobile-390px.png') });
  });
});
