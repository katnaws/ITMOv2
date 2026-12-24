import { Check, ChevronDown, X } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import type { McpHistoryEntry, Mode } from '@/lib/api';
import { TOOL_LABELS } from '@/lib/format';

interface HistoryDialogProps {
  open: boolean;
  mode: Mode;
  history: McpHistoryEntry[];
  onOpenChange: (open: boolean) => void;
}

export function HistoryDialog({ open, mode, history, onOpenChange }: HistoryDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="rounded-2xl border-border p-6 shadow-2xl sm:max-w-[680px]">
        <DialogHeader>
          <DialogTitle className="text-xl font-extrabold">История MCP-вызовов</DialogTitle>
          <DialogDescription>
            {mode === 'demo' ? 'Демопространство' : mode === 'empty' ? 'Чистая база' : 'Мои задания'} · браузер → backend → MCP → SQLite
          </DialogDescription>
        </DialogHeader>

        <div className="max-h-[58vh] overflow-y-auto">
          {history.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">Вызовов в текущем режиме пока нет.</p>
          ) : (
            [...history].reverse().map((entry, index) => (
              <details key={`${entry.time}-${index}`} className="border-t border-border">
                <summary className="flex cursor-pointer list-none items-center gap-3 py-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-md px-1">
                  <span
                    className={`grid h-7 w-7 place-items-center rounded-md ${
                      entry.result.isError ? 'bg-destructive/10 text-destructive' : 'bg-success/10 text-success'
                    }`}
                  >
                    {entry.result.isError ? <X className="h-3.5 w-3.5" /> : <Check className="h-3.5 w-3.5" />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <strong className="block text-xs font-bold">{TOOL_LABELS[entry.tool] ?? entry.tool}</strong>
                    <code className="font-mono text-[11px] text-muted-foreground">{entry.tool}</code>
                  </div>
                  <time className="font-mono text-xs text-muted-foreground">
                    {new Date(entry.time).toLocaleTimeString('ru-RU')}
                  </time>
                  <ChevronDown className="h-4 w-4 text-muted-foreground" />
                </summary>
                <pre className="mb-3 overflow-x-auto whitespace-pre-wrap break-words rounded-lg bg-secondary/70 p-3 font-mono text-xs leading-relaxed text-secondary-foreground">
                  {JSON.stringify({ arguments: entry.arguments, result: entry.result }, null, 2)}
                </pre>
              </details>
            ))
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
