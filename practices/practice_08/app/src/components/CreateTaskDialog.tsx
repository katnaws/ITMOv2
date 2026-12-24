import { useEffect, useRef, useState, type FormEvent } from 'react';
import { AlertCircle, Loader2, Plus, RotateCcw } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { errorMessage, type Mode, type Task } from '@/lib/api';
import { localIsoDate } from '@/lib/format';
import { hasErrors, validateTask, type FieldErrors, type TaskDraft } from '@/lib/validation';

interface CreateTaskDialogProps {
  open: boolean;
  mode: Mode;
  courses: string[];
  onOpenChange: (open: boolean) => void;
  onSubmit: (draft: TaskDraft) => Promise<Task>;
}

const FIELD_ORDER: (keyof TaskDraft)[] = ['title', 'course', 'deadline'];

export function CreateTaskDialog({ open, mode, courses, onOpenChange, onSubmit }: CreateTaskDialogProps) {
  const [draft, setDraft] = useState<TaskDraft>({ title: '', course: '', deadline: localIsoDate(7) });
  const [errors, setErrors] = useState<FieldErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  // Синхронная блокировка двойного клика / повторного Enter (доработка TaskForm из практики 4).
  const inFlightRef = useRef(false);
  const titleRef = useRef<HTMLInputElement>(null);
  const courseRef = useRef<HTMLInputElement>(null);
  const deadlineRef = useRef<HTMLInputElement>(null);

  const refs = { title: titleRef, course: courseRef, deadline: deadlineRef };

  useEffect(() => {
    if (open) {
      setErrors({});
      setSubmitError(null);
    }
  }, [open]);

  function update(field: keyof TaskDraft, value: string) {
    setDraft((current) => ({ ...current, [field]: value }));
    if (errors[field]) setErrors((current) => ({ ...current, [field]: undefined }));
  }

  function describedBy(field: keyof TaskDraft, hint?: string) {
    return [hint, errors[field] ? `task-${field}-error` : null].filter(Boolean).join(' ') || undefined;
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inFlightRef.current) return;

    const validation = validateTask(draft);
    setErrors(validation);
    if (hasErrors(validation)) {
      const firstInvalid = FIELD_ORDER.find((field) => validation[field]);
      if (firstInvalid) refs[firstInvalid].current?.focus();
      return;
    }

    inFlightRef.current = true;
    setIsSubmitting(true);
    setSubmitError(null);
    try {
      await onSubmit({
        title: draft.title.trim(),
        course: draft.course.trim(),
        deadline: draft.deadline.trim(),
      });
      setDraft({ title: '', course: draft.course.trim(), deadline: localIsoDate(7) });
      onOpenChange(false);
    } catch (error) {
      // При ошибке API введённый текст остаётся в полях без потерь.
      setSubmitError(errorMessage(error));
    } finally {
      inFlightRef.current = false;
      setIsSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(nextOpen) => !isSubmitting && onOpenChange(nextOpen)}>
      <DialogContent className="rounded-2xl border-border p-6 shadow-2xl sm:max-w-[470px]">
        <DialogHeader>
          <DialogTitle className="text-xl font-extrabold">Новое задание</DialogTitle>
          <DialogDescription>
            {mode === 'demo'
              ? 'Задание будет добавлено в демопространство. Ваши задания хранятся отдельно.'
              : 'Что нужно сделать и к какому сроку? Отправить форму можно клавишей Enter.'}
          </DialogDescription>
        </DialogHeader>

        <form noValidate aria-label="Новое учебное задание" aria-busy={isSubmitting} onSubmit={handleSubmit} className="flex flex-col gap-4">
          <div className="flex flex-col gap-2">
            <Label htmlFor="task-title">Название задания</Label>
            <Input
              id="task-title"
              ref={titleRef}
              autoFocus
              value={draft.title}
              disabled={isSubmitting}
              onChange={(event) => update('title', event.target.value)}
              placeholder="Например, подготовить защиту практики 8"
              autoComplete="off"
              aria-required="true"
              aria-invalid={Boolean(errors.title)}
              aria-describedby={describedBy('title')}
            />
            {errors.title && (
              <p id="task-title-error" role="alert" className="text-xs font-semibold text-destructive">
                {errors.title}
              </p>
            )}
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor="task-course">Курс</Label>
            <Input
              id="task-course"
              ref={courseRef}
              value={draft.course}
              disabled={isSubmitting}
              onChange={(event) => update('course', event.target.value)}
              placeholder="Например: Технологии ИИ"
              list="course-options"
              autoComplete="off"
              aria-required="true"
              aria-invalid={Boolean(errors.course)}
              aria-describedby={describedBy('course')}
            />
            <datalist id="course-options">
              {courses.map((course) => (
                <option key={course} value={course} />
              ))}
            </datalist>
            {errors.course && (
              <p id="task-course-error" role="alert" className="text-xs font-semibold text-destructive">
                {errors.course}
              </p>
            )}
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor="task-deadline">Дедлайн</Label>
            <Input
              id="task-deadline"
              ref={deadlineRef}
              value={draft.deadline}
              disabled={isSubmitting}
              onChange={(event) => update('deadline', event.target.value)}
              placeholder="ГГГГ-ММ-ДД"
              inputMode="numeric"
              autoComplete="off"
              className="font-mono"
              aria-required="true"
              aria-invalid={Boolean(errors.deadline)}
              aria-describedby={describedBy('deadline', 'task-deadline-hint')}
            />
            <p id="task-deadline-hint" className="text-xs text-muted-foreground">
              Формат ГГГГ-ММ-ДД, дата по московскому времени.
            </p>
            {errors.deadline && (
              <p id="task-deadline-error" role="alert" className="text-xs font-semibold text-destructive">
                {errors.deadline}
              </p>
            )}
          </div>

          {submitError && (
            <Alert variant="destructive" role="alert">
              <AlertCircle aria-hidden="true" className="h-4 w-4" />
              <AlertTitle>Не удалось сохранить задание</AlertTitle>
              <AlertDescription className="flex flex-col gap-2.5">
                <p>{submitError}</p>
                <p className="text-xs text-foreground/80">Введённые данные сохранены. Исправьте их или повторите отправку.</p>
                <Button type="submit" variant="outline" size="sm" className="self-start" disabled={isSubmitting}>
                  <RotateCcw aria-hidden="true" />
                  Повторить отправку
                </Button>
              </AlertDescription>
            </Alert>
          )}

          <DialogFooter className="mt-1">
            <DialogClose asChild>
              <Button type="button" variant="secondary" disabled={isSubmitting}>
                Отмена
              </Button>
            </DialogClose>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? (
                <>
                  <Loader2 aria-hidden="true" className="animate-spin" />
                  Сохраняем…
                </>
              ) : (
                <>
                  <Plus aria-hidden="true" />
                  Добавить задание
                </>
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
