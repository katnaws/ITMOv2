import { useEffect, useRef, useState, type FormEvent } from 'react';
import { AlertCircle, CalendarDays, Check, Loader2 } from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { errorMessage, type Mode, type Task } from '@/lib/api';
import { formatDate } from '@/lib/format';
import { MESSAGES, validateDeadline } from '@/lib/validation';

interface DeadlineDialogProps {
  task: Task | null;
  mode?: Mode;
  onOpenChange: (open: boolean) => void;
  onSave: (task: Task, deadline: string) => Promise<void>;
}

export function DeadlineDialog({ task, mode = 'demo', onOpenChange, onSave }: DeadlineDialogProps) {
  const [value, setValue] = useState('');
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const inFlightRef = useRef(false);

  useEffect(() => {
    if (task) {
      setValue(task.deadline);
      setFieldError(null);
      setSaveError(null);
    }
  }, [task]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!task || inFlightRef.current) return;
    const trimmed = value.trim();
    const error = validateDeadline(trimmed) ?? (trimmed === task.deadline ? MESSAGES.deadlineUnchanged : undefined);
    setFieldError(error ?? null);
    if (error) return;

    inFlightRef.current = true;
    setIsSaving(true);
    setSaveError(null);
    try {
      await onSave(task, trimmed);
    } catch (failure) {
      setSaveError(errorMessage(failure));
    } finally {
      inFlightRef.current = false;
      setIsSaving(false);
    }
  }

  return (
    <Dialog open={task !== null} onOpenChange={(open) => !isSaving && onOpenChange(open)}>
      <DialogContent className="rounded-2xl border-border p-6 shadow-2xl sm:max-w-[470px]">
        <DialogHeader>
          <DialogTitle className="text-xl font-extrabold">Перенос дедлайна</DialogTitle>
          <DialogDescription>
            {mode === 'demo'
              ? 'Изменение в демопространстве. Ваши задания хранятся отдельно.'
              : 'Выберите новый срок для этого задания. Статус и название сохранятся.'}
          </DialogDescription>
        </DialogHeader>

        {task && (
          <div className="flex flex-col gap-1.5 rounded-xl border border-border bg-accent/60 p-3.5">
            <strong className="text-sm font-bold">{task.title}</strong>
            <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <CalendarDays aria-hidden="true" className="h-3.5 w-3.5 text-primary" />
              Текущий срок: <span className="font-mono">{formatDate(task.deadline)}</span>
            </span>
          </div>
        )}

        <form noValidate onSubmit={handleSubmit} className="flex flex-col gap-4" aria-busy={isSaving}>
          <div className="flex flex-col gap-2">
            <Label htmlFor="new-deadline">Новая дата сдачи</Label>
            <Input
              id="new-deadline"
              autoFocus
              value={value}
              disabled={isSaving}
              onChange={(event) => {
                setValue(event.target.value);
                setFieldError(null);
              }}
              placeholder="ГГГГ-ММ-ДД"
              inputMode="numeric"
              className="font-mono"
              autoComplete="off"
              aria-invalid={Boolean(fieldError)}
              aria-describedby={fieldError ? 'new-deadline-error' : 'new-deadline-help'}
            />
            <p id="new-deadline-help" className="text-xs text-muted-foreground">
              Можно выбрать и прошедшую дату. Формат ГГГГ-ММ-ДД.
            </p>
            {fieldError && (
              <p id="new-deadline-error" role="alert" className="text-xs font-semibold text-destructive">
                {fieldError}
              </p>
            )}
          </div>

          {saveError && (
            <Alert variant="destructive" role="alert">
              <AlertCircle aria-hidden="true" className="h-4 w-4" />
              <AlertDescription>{saveError} Проверьте дату и нажмите «Сохранить срок» ещё раз.</AlertDescription>
            </Alert>
          )}

          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="secondary" disabled={isSaving}>
                Отмена
              </Button>
            </DialogClose>
            <Button type="submit" disabled={isSaving}>
              {isSaving ? (
                <>
                  <Loader2 aria-hidden="true" className="animate-spin" />
                  Сохраняем…
                </>
              ) : (
                <>
                  <Check aria-hidden="true" />
                  Сохранить срок
                </>
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
