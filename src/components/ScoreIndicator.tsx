import type { PriorityLabel } from '../types/crm';
import { getPriorityColorClass, PRIORITY_LABELS } from '../utils/format';

interface ScoreIndicatorProps {
  score: number;
  priority: PriorityLabel;
  compact?: boolean;
}

export function ScoreIndicator({ score, priority, compact = false }: ScoreIndicatorProps) {
  const safeScore = Math.max(0, Math.min(100, Number(score || 0)));
  const barColor =
    priority === 'high'
      ? 'bg-[#1B4332]'
      : priority === 'medium'
        ? 'bg-[#B07A19]'
        : 'bg-[#8E9691]';

  if (compact) {
    return (
      <div className="min-w-[92px]">
        <div className="flex items-baseline justify-between gap-2 text-xs">
          <span className="font-mono font-medium tabular-nums text-[#1C211E]">
            {safeScore}
          </span>
          <span className={`font-medium ${getPriorityColorClass(priority)}`}>
            {PRIORITY_LABELS[priority]}
          </span>
        </div>
        <div
          className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-[#EAEDE9]"
          role="progressbar"
          aria-valuenow={safeScore}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label={`Lead score ${safeScore} out of 100`}
        >
          <div
            className={`h-full ${barColor} transition-all duration-200`}
            style={{ width: `${safeScore}%` }}
          />
        </div>
      </div>
    );
  }

  return (
    <div>
      <div className="flex items-baseline justify-between gap-4">
        <div className="flex items-baseline gap-2">
          <span className="font-mono text-2xl font-semibold tabular-nums text-[#1C211E]">
            {safeScore}
          </span>
          <span className="text-xs text-[#646E68] tabular-nums">/ 100</span>
        </div>
        <span className={`text-sm font-medium ${getPriorityColorClass(priority)}`}>
          {PRIORITY_LABELS[priority]} priority
        </span>
      </div>
      <div
        className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[#EAEDE9]"
        role="progressbar"
        aria-valuenow={safeScore}
        aria-valuemin={0}
        aria-valuemax={100}
      >
        <div
          className={`h-full ${barColor} transition-all duration-200`}
          style={{ width: `${safeScore}%` }}
        />
      </div>
    </div>
  );
}
