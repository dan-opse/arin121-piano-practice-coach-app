import React from 'react';
import { ArrowRight, RotateCcw, CheckCircle2 } from 'lucide-react';
import type { BlockReportInput, ParsedReview, PracticeBlock } from '../types/coach';

interface StageReviewProps {
  piece: string;
  timeAvailable: number;
  review: ParsedReview;
  blocks: PracticeBlock[];
  reports: Record<number, BlockReportInput>;
  isFinished: boolean;
  isLoading: boolean;
  onPlanNextSession: () => void;
  onNewPiece: () => void;
  onFinish: () => void;
}

export const StageReview: React.FC<StageReviewProps> = ({
  piece,
  timeAvailable,
  review,
  blocks,
  reports,
  isFinished,
  isLoading,
  onPlanNextSession,
  onNewPiece,
  onFinish,
}) => {
  if (isFinished) {
    const reportedBlocks = blocks.filter((b) => !b.isWarmup && !b.isBreak);
    return (
      <section aria-label="Session summary" className="bg-white border border-[#E2E4E0] rounded-xl p-6 sm:p-8 space-y-6">
        <div className="flex items-start gap-3">
          <CheckCircle2 className="w-7 h-7 text-[#2B4C7E] shrink-0 mt-0.5" aria-hidden="true" />
          <div>
            <h2 className="font-serif text-2xl sm:text-3xl font-semibold text-[#181A1B]">
              Session complete
            </h2>
            <p className="text-base text-[#525860] mt-1">
              {piece} · <span className="font-mono tabular-nums">{timeAvailable} min</span>
            </p>
          </div>
        </div>

        <div className="divide-y divide-[#E2E4E0] border-t border-b border-[#E2E4E0]">
          {reportedBlocks.map((block) => {
            const rep = reports[block.blockNumber];
            const statusText =
              rep?.outcome === 'goal_met'
                ? 'Goal met'
                : rep?.outcome === 'partly'
                  ? 'Partly met'
                  : rep?.outcome === 'not_yet'
                    ? 'Not yet'
                    : 'Not reported';

            return (
              <div key={block.blockNumber} className="py-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="font-semibold text-base text-[#181A1B]">
                    Block {block.blockNumber} · {block.targetLabel}
                  </p>
                  {rep?.whatWentWrong && (
                    <p className="text-sm text-[#525860] mt-0.5">{rep.whatWentWrong}</p>
                  )}
                </div>
                <div className="flex items-center gap-3 text-sm font-medium text-[#181A1B]">
                  <span>{statusText}</span>
                  {rep?.tempoReached && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">{rep.tempoReached} BPM</span>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {review.nextSessionFocus.length > 0 && (
          <div className="bg-[#EDF2F8] border border-[#2B4C7E]/25 rounded-xl p-5 space-y-2">
            <h3 className="text-base font-semibold text-[#2B4C7E]">Carry into next session</h3>
            <ul className="space-y-1.5 text-base text-[#181A1B]">
              {review.nextSessionFocus.map((point, idx) => (
                <li key={idx}>{point}</li>
              ))}
            </ul>
          </div>
        )}

        <div className="pt-2">
          <button
            type="button"
            onClick={onNewPiece}
            className="min-h-[48px] px-6 py-3 bg-[#2B4C7E] text-white font-semibold text-base rounded-lg hover:bg-[#1F3A63] transition-colors flex items-center gap-2 cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" aria-hidden="true" />
            <span>Start a new piece</span>
          </button>
        </div>
      </section>
    );
  }

  return (
    <section aria-label="Stage 3: Session review" className="space-y-6">
      <div>
        <p className="text-sm font-medium text-[#2B4C7E]">Review</p>
        <h2 className="font-serif text-2xl sm:text-3xl font-semibold text-[#181A1B] mt-1">
          Coach feedback &amp; next steps
        </h2>
      </div>

      <div className="bg-white border border-[#E2E4E0] rounded-xl p-6 sm:p-8 space-y-6">
        {review.introNote && (
          <p className="text-base sm:text-lg text-[#525860] leading-relaxed">{review.introNote}</p>
        )}

        {review.blockSections.length > 0 ? (
          <div className="divide-y divide-[#E2E4E0]">
            {review.blockSections.map((section, idx) => (
              <div key={idx} className="py-5 first:pt-0 last:pb-0 space-y-1.5">
                <h3 className="text-base sm:text-lg font-semibold text-[#181A1B]">{section.title}</h3>
                <p className="text-base sm:text-lg text-[#181A1B] leading-relaxed">{section.body}</p>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-base sm:text-lg text-[#181A1B] leading-relaxed whitespace-pre-line">
            {review.rawText}
          </p>
        )}

        {review.tempoRoute && (
          <div className="pt-4 border-t border-[#E2E4E0]">
            <p className="text-base font-medium text-[#525860]">
              <span className="font-semibold text-[#181A1B]">Updated tempo route: </span>
              <span className="font-mono tabular-nums">{review.tempoRoute}</span>
            </p>
          </div>
        )}

        {review.nextSessionFocus.length > 0 && (
          <div className="bg-[#EDF2F8] border border-[#2B4C7E]/30 rounded-xl p-6 space-y-2.5">
            <h3 className="text-base sm:text-lg font-semibold text-[#2B4C7E]">Next session focus</h3>
            <ul className="space-y-2 text-base sm:text-lg text-[#181A1B] leading-relaxed">
              {review.nextSessionFocus.map((point, idx) => (
                <li key={idx}>{point}</li>
              ))}
            </ul>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-3 pt-2">
          <button
            type="button"
            disabled={isLoading}
            onClick={onPlanNextSession}
            className="min-h-[48px] px-6 py-3 bg-[#2B4C7E] text-white font-semibold text-base rounded-lg hover:bg-[#1F3A63] disabled:opacity-45 transition-colors flex items-center gap-2 whitespace-nowrap cursor-pointer"
          >
            <span>{isLoading ? 'Planning next session...' : 'Plan my next session'}</span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            disabled={isLoading}
            onClick={onNewPiece}
            className="min-h-[48px] px-5 py-3 bg-white border border-[#D4D7D2] text-[#181A1B] font-semibold text-base rounded-lg hover:bg-[#FAFBF9] transition-colors whitespace-nowrap cursor-pointer"
          >
            New piece
          </button>

          <button
            type="button"
            disabled={isLoading}
            onClick={onFinish}
            className="min-h-[48px] px-5 py-3 bg-white border border-[#D4D7D2] text-[#525860] font-semibold text-base rounded-lg hover:text-[#181A1B] hover:bg-[#FAFBF9] transition-colors whitespace-nowrap cursor-pointer"
          >
            Finish
          </button>
        </div>
      </div>
    </section>
  );
};
