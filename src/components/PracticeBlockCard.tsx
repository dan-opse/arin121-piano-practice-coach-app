import React from 'react';
import {
  Play,
  Pause,
  SkipForward,
  Volume2,
  Square,
  HeartHandshake,
  Check,
} from 'lucide-react';
import type { BlockOutcome, BlockReportInput, PracticeBlock } from '../types/coach';

interface PracticeBlockCardProps {
  block: PracticeBlock;
  isActive: boolean;
  isCompleted: boolean;
  secondsRemaining: number;
  isTimerRunning: boolean;
  isMetronomePlaying: boolean;
  report: BlockReportInput | undefined;
  showReportForm: boolean;
  isReportLocked: boolean;
  isSubmittingPain: boolean;
  onStartTimer: () => void;
  onPauseTimer: () => void;
  onSkipBlock: () => void;
  onFocusBlock: () => void;
  onToggleMetronome: () => void;
  onReportPain: () => void;
  onUpdateReport: (patch: Partial<BlockReportInput>) => void;
}

function formatTimer(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export const PracticeBlockCard: React.FC<PracticeBlockCardProps> = ({
  block,
  isActive,
  isCompleted,
  secondsRemaining,
  isTimerRunning,
  isMetronomePlaying,
  report,
  showReportForm,
  isReportLocked,
  isSubmittingPain,
  onStartTimer,
  onPauseTimer,
  onSkipBlock,
  onFocusBlock,
  onToggleMetronome,
  onReportPain,
  onUpdateReport,
}) => {
  const needsReport = showReportForm && !block.isWarmup && !block.isBreak;

  const outcomeOptions: Array<{
    value: BlockOutcome;
    label: string;
  }> = [
    { value: 'goal_met', label: 'Goal met' },
    { value: 'partly', label: 'Partly' },
    { value: 'not_yet', label: 'Not yet' },
  ];

  return (
    <article
      aria-current={isActive ? 'step' : undefined}
      className={`rounded-xl border transition-opacity duration-200 ${
        isActive
          ? 'bg-white border-[#2B4C7E] ring-1 ring-[#2B4C7E]/20 shadow-sm opacity-100'
          : 'bg-[#FAFBF9] border-[#E2E4E0] opacity-65 hover:opacity-95'
      }`}
    >
      <div className="p-6 sm:p-8 space-y-6">
        {/* Card header: Block N · Minutes · Target */}
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2 text-sm text-[#525860]">
              <span className={`font-semibold ${isActive ? 'text-[#2B4C7E]' : 'text-[#181A1B]'}`}>
                Block {block.blockNumber}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">{block.minutes} min</span>
              {isCompleted && !isActive && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-medium text-[#166534]">Completed</span>
                </>
              )}
              {isActive && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-semibold text-[#2B4C7E]">Current block</span>
                </>
              )}
            </div>
            <h3 className="font-serif text-xl sm:text-2xl font-semibold text-[#181A1B]">
              {block.targetLabel}
            </h3>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {!isActive && (
              <button
                type="button"
                onClick={onFocusBlock}
                className="min-h-[44px] px-4 py-2 text-sm font-semibold text-[#2B4C7E] bg-[#EDF2F8] hover:bg-[#DFE8F4] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Practise this block
              </button>
            )}

            {/* Metronome button on every card */}
            {block.bpm !== null ? (
              <button
                type="button"
                onClick={onToggleMetronome}
                aria-pressed={isMetronomePlaying}
                className={`min-h-[44px] px-4 py-2 text-sm font-semibold rounded-lg border transition-colors flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer ${
                  isMetronomePlaying
                    ? 'bg-[#2B4C7E] text-white border-[#2B4C7E]'
                    : 'bg-white text-[#181A1B] border-[#D4D7D2] hover:border-[#2B4C7E]'
                }`}
              >
                {isMetronomePlaying ? (
                  <Square className="w-4 h-4 fill-current" aria-hidden="true" />
                ) : (
                  <Volume2 className="w-4 h-4" aria-hidden="true" />
                )}
                <span className="font-mono tabular-nums">
                  {isMetronomePlaying ? `Stop ${block.bpm} BPM` : `Metronome ${block.bpm} BPM`}
                </span>
              </button>
            ) : (
              <span className="text-sm text-[#525860] px-2">No fixed BPM</span>
            )}
          </div>
        </div>

        {/* Method, Tempo, Goal — large readable type for music stand */}
        <dl className="grid grid-cols-1 md:grid-cols-3 gap-5 pt-2 border-t border-[#E2E4E0]">
          <div className="space-y-1">
            <dt className="text-sm font-semibold text-[#525860]">Method</dt>
            <dd className="text-base sm:text-lg text-[#181A1B] leading-relaxed">
              {block.method || 'Follow the target tempo and clean-run goal.'}
            </dd>
          </div>
          <div className="space-y-1">
            <dt className="text-sm font-semibold text-[#525860]">Tempo</dt>
            <dd className="text-base sm:text-lg font-mono tabular-nums text-[#181A1B] leading-relaxed">
              {block.tempo || 'Comfortable slow tempo'}
            </dd>
          </div>
          <div className="space-y-1">
            <dt className="text-sm font-semibold text-[#525860]">Goal</dt>
            <dd className="text-base sm:text-lg font-medium text-[#181A1B] leading-relaxed">
              {block.goal || 'Complete calmly without rushing.'}
            </dd>
          </div>
        </dl>

        {/* Active Block Timer + Pain button */}
        <div className="flex flex-wrap items-center justify-between gap-4 pt-4 border-t border-[#E2E4E0]">
          {isActive ? (
            <div className="flex flex-wrap items-center gap-4">
              <div
                aria-label="Block timer"
                className="font-mono tabular-nums text-3xl sm:text-4xl font-semibold text-[#181A1B] tracking-tight min-w-[110px]"
              >
                {formatTimer(secondsRemaining)}
              </div>

              <div className="flex items-center gap-3">
                {isTimerRunning ? (
                  <button
                    type="button"
                    onClick={onPauseTimer}
                    className="min-h-[48px] px-6 py-3 bg-[#181A1B] text-white font-semibold text-base rounded-lg hover:bg-[#333638] transition-colors flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Pause className="w-5 h-5" aria-hidden="true" />
                    <span>Pause</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onStartTimer}
                    className="min-h-[48px] px-6 py-3 bg-[#2B4C7E] text-white font-semibold text-base rounded-lg hover:bg-[#1F3A63] transition-colors flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Play className="w-5 h-5" aria-hidden="true" />
                    <span>{secondsRemaining < block.minutes * 60 ? 'Resume' : 'Start timer'}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={onSkipBlock}
                  className="min-h-[48px] px-5 py-3 bg-[#FAFBF9] border border-[#D4D7D2] text-[#181A1B] font-semibold text-base rounded-lg hover:bg-[#EEF0EC] transition-colors flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <SkipForward className="w-5 h-5" aria-hidden="true" />
                  <span>Skip</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="text-sm font-mono tabular-nums text-[#525860]">
              Timer: {block.minutes}:00
            </div>
          )}

          {/* Visible "I have pain or discomfort" button on every card */}
          <button
            type="button"
            disabled={isSubmittingPain}
            onClick={onReportPain}
            className="min-h-[44px] px-4 py-2 text-sm font-medium text-[#991B1B] bg-[#FEF2F2] hover:bg-[#FEE2E2] border border-[#FECACA] rounded-lg transition-colors flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
          >
            <HeartHandshake className="w-4 h-4" aria-hidden="true" />
            <span>I have pain or discomfort</span>
          </button>
        </div>

        {/* Stage 3 inline report form under each trouble-spot card (not warm-up/break) */}
        {needsReport && isReportLocked && (
          <div className="pt-4 border-t border-[#E2E4E0] flex flex-wrap items-center gap-3 text-sm sm:text-base text-[#525860]">
            <span className="font-semibold text-[#181A1B]">Reported:</span>
            <span>
              {report?.outcome === 'goal_met'
                ? 'Goal met'
                : report?.outcome === 'partly'
                  ? 'Partly'
                  : report?.outcome === 'not_yet'
                    ? 'Not yet'
                    : 'Not reported'}
            </span>
            {report?.tempoReached && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">{report.tempoReached} BPM</span>
              </>
            )}
            {report?.whatWentWrong && (
              <>
                <span aria-hidden="true">·</span>
                <span>{report.whatWentWrong}</span>
              </>
            )}
          </div>
        )}

        {needsReport && !isReportLocked && (
          <div className="pt-5 border-t border-[#E2E4E0] space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-base font-semibold text-[#181A1B]">
                Report for Block {block.blockNumber} ({block.targetLabel})
              </h4>
              {block.isWarmup && <span className="text-sm text-[#525860]">Warm-up needs no report</span>}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-end">
              <div className="lg:col-span-5 space-y-1.5">
                <span className="block text-sm font-medium text-[#525860]">How did it go?</span>
                <div className="grid grid-cols-3 gap-2" role="group" aria-label={`Outcome for Block ${block.blockNumber}`}>
                  {outcomeOptions.map((opt) => {
                    const selected = report?.outcome === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => onUpdateReport({ outcome: opt.value })}
                        className={`min-h-[48px] px-3 py-2 text-sm sm:text-base font-semibold rounded-lg border transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer ${
                          selected
                            ? 'bg-[#2B4C7E] text-white border-[#2B4C7E] shadow-sm'
                            : 'bg-white text-[#181A1B] border-[#D4D7D2] hover:border-[#2B4C7E] hover:bg-[#EDF2F8]/50'
                        }`}
                      >
                        {selected && <Check className="w-4 h-4 shrink-0" aria-hidden="true" />}
                        <span>{opt.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="lg:col-span-3 space-y-1.5">
                <label
                  htmlFor={`tempo-reached-${block.blockNumber}`}
                  className="block text-sm font-medium text-[#525860]"
                >
                  Tempo reached (BPM)
                </label>
                <input
                  id={`tempo-reached-${block.blockNumber}`}
                  type="number"
                  min={20}
                  max={260}
                  value={report?.tempoReached ?? ''}
                  onChange={(e) => onUpdateReport({ tempoReached: e.target.value })}
                  placeholder={block.bpm ? String(block.bpm) : 'e.g. 60'}
                  className="w-full min-h-[48px] px-3.5 py-2.5 font-mono tabular-nums text-base bg-white border border-[#D4D7D2] rounded-lg text-[#181A1B] placeholder:text-[#7B838D] focus:outline-none focus:ring-2 focus:ring-[#2B4C7E]"
                />
              </div>

              <div className="lg:col-span-4 space-y-1.5">
                <label
                  htmlFor={`went-wrong-${block.blockNumber}`}
                  className="block text-sm font-medium text-[#525860]"
                >
                  What still went wrong (optional)
                </label>
                <input
                  id={`went-wrong-${block.blockNumber}`}
                  type="text"
                  value={report?.whatWentWrong ?? ''}
                  onChange={(e) => onUpdateReport({ whatWentWrong: e.target.value })}
                  placeholder="e.g. Left hand rushed bar 15"
                  className="w-full min-h-[48px] px-3.5 py-2.5 text-base bg-white border border-[#D4D7D2] rounded-lg text-[#181A1B] placeholder:text-[#7B838D] focus:outline-none focus:ring-2 focus:ring-[#2B4C7E]"
                />
              </div>
            </div>
          </div>
        )}
      </div>
    </article>
  );
};
