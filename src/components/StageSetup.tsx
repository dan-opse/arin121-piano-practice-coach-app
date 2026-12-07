import React, { useState } from 'react';
import { Plus, Trash2, Send, AlertCircle } from 'lucide-react';
import type { TroubleSpotInput } from '../types/coach';

interface StageSetupProps {
  piece: string;
  onPieceChange: (val: string) => void;
  timeAvailable: number;
  onTimeAvailableChange: (val: number) => void;
  troubleSpots: TroubleSpotInput[];
  onAddSpot: () => void;
  onRemoveSpot: (id: string) => void;
  onUpdateSpot: (id: string, field: keyof TroubleSpotInput, value: string) => void;
  teacherInstructions: string;
  onTeacherInstructionsChange: (val: string) => void;
  clarifyingQuestion: string | null;
  onSendClarification: (answer: string) => void;
  onSubmitPlan: () => void;
  isLoading: boolean;
  isCollapsed: boolean;
  onToggleCollapse: () => void;
}

export const StageSetup: React.FC<StageSetupProps> = ({
  piece,
  onPieceChange,
  timeAvailable,
  onTimeAvailableChange,
  troubleSpots,
  onAddSpot,
  onRemoveSpot,
  onUpdateSpot,
  teacherInstructions,
  onTeacherInstructionsChange,
  clarifyingQuestion,
  onSendClarification,
  onSubmitPlan,
  isLoading,
  isCollapsed,
  onToggleCollapse,
}) => {
  const [clarifyReply, setClarifyReply] = useState('');

  const missingFields: string[] = [];
  if (!piece.trim()) {
    missingFields.push('Piece');
  }
  if (!Number.isFinite(timeAvailable) || timeAvailable < 5 || timeAvailable > 120) {
    missingFields.push('Time available (5–120 min)');
  }
  if (troubleSpots.length === 0) {
    missingFields.push('At least one trouble spot');
  } else {
    troubleSpots.forEach((spot, index) => {
      const n = index + 1;
      const missingSpotParts: string[] = [];
      if (!spot.barsFrom.trim()) missingSpotParts.push('Bars from');
      if (!spot.barsTo.trim()) missingSpotParts.push('Bars to');
      if (!spot.whatGoesWrong.trim()) missingSpotParts.push('What goes wrong');
      if (missingSpotParts.length > 0) {
        missingFields.push(`Spot ${n} (${missingSpotParts.join(', ')})`);
      }
    });
  }

  const canSubmit = missingFields.length === 0 && !isLoading;

  const handleClarifySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!clarifyReply.trim() || isLoading) return;
    onSendClarification(clarifyReply.trim());
    setClarifyReply('');
  };

  if (isCollapsed) {
    return (
      <section aria-label="Session setup summary" className="bg-white border border-[#E2E4E0] rounded-xl px-6 py-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm sm:text-base text-[#525860]">
            <span className="font-semibold text-[#181A1B]">1. Session setup</span>
            <span aria-hidden="true">·</span>
            <span className="font-medium text-[#181A1B]">{piece}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">{timeAvailable} min</span>
            <span aria-hidden="true">·</span>
            <span>
              {troubleSpots.length} {troubleSpots.length === 1 ? 'trouble spot' : 'trouble spots'}
            </span>
          </div>
          <button
            type="button"
            onClick={onToggleCollapse}
            className="min-h-[44px] px-4 py-2 text-sm font-medium text-[#2B4C7E] hover:bg-[#EDF2F8] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            View setup details
          </button>
        </div>
      </section>
    );
  }

  return (
    <section aria-label="Stage 1: Set up the session" className="space-y-6">
      <div className="flex flex-wrap items-baseline justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-[#2B4C7E]">Stage 1 of 3</p>
          <h2 className="font-serif text-2xl sm:text-3xl font-semibold text-[#181A1B] mt-1">
            Set up your practice session
          </h2>
        </div>
        {piece.trim() && (
          <span className="text-sm text-[#525860]">
            In-memory session · Nothing saved after you leave
          </span>
        )}
      </div>

      {clarifyingQuestion && (
        <div
          role="region"
          aria-label="Coach question"
          className="bg-[#EDF2F8] border border-[#2B4C7E]/30 rounded-xl p-6 space-y-4"
        >
          <div className="space-y-2">
            <p className="text-sm font-semibold text-[#2B4C7E]">Coach needs one detail first</p>
            <p className="text-base sm:text-lg text-[#181A1B] leading-relaxed whitespace-pre-line">
              {clarifyingQuestion}
            </p>
          </div>
          <form onSubmit={handleClarifySubmit} className="flex flex-col sm:flex-row gap-3">
            <label htmlFor="clarify-reply" className="sr-only">
              Your answer to the coach
            </label>
            <input
              id="clarify-reply"
              type="text"
              value={clarifyReply}
              onChange={(e) => setClarifyReply(e.target.value)}
              placeholder="Type your answer here (for example: uneven rhythm, or bars 12–16)..."
              className="flex-1 min-h-[48px] px-4 py-3 text-base bg-white border border-[#CBD2D9] rounded-lg text-[#181A1B] placeholder:text-[#7B838D] focus:outline-none focus:ring-2 focus:ring-[#2B4C7E] focus:border-[#2B4C7E]"
              disabled={isLoading}
            />
            <button
              type="submit"
              disabled={!clarifyReply.trim() || isLoading}
              className="min-h-[48px] px-6 py-3 bg-[#2B4C7E] text-white font-semibold text-base rounded-lg hover:bg-[#1F3A63] disabled:opacity-45 disabled:cursor-not-allowed transition-colors flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Send className="w-4 h-4" aria-hidden="true" />
              <span>{isLoading ? 'Sending...' : 'Send answer'}</span>
            </button>
          </form>
        </div>
      )}

      <div className="bg-white border border-[#E2E4E0] rounded-xl p-6 sm:p-8 space-y-8">
        {/* Piece & Time row */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 space-y-2">
            <label htmlFor="piece-input" className="block text-base font-semibold text-[#181A1B]">
              Piece <span className="text-[#2B4C7E]">(required)</span>
            </label>
            <input
              id="piece-input"
              type="text"
              value={piece}
              onChange={(e) => onPieceChange(e.target.value)}
              placeholder="e.g. Bach Invention No. 8 in F major"
              className="w-full min-h-[48px] px-4 py-3 text-base sm:text-lg bg-[#FAFBF9] border border-[#D4D7D2] rounded-lg text-[#181A1B] placeholder:text-[#7B838D] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#2B4C7E] focus:border-[#2B4C7E]"
            />
          </div>

          <div className="lg:col-span-5 space-y-2">
            <div className="flex items-center justify-between">
              <label htmlFor="time-input" className="block text-base font-semibold text-[#181A1B]">
                Time available <span className="text-[#2B4C7E]">(required)</span>
              </label>
              <span className="font-mono tabular-nums text-base font-semibold text-[#2B4C7E]">
                {timeAvailable} min
              </span>
            </div>
            <div className="flex items-center gap-3">
              <input
                id="time-range"
                type="range"
                min={5}
                max={120}
                step={5}
                value={Math.min(120, Math.max(5, timeAvailable || 30))}
                onChange={(e) => onTimeAvailableChange(Number(e.target.value))}
                aria-label="Time available slider in minutes"
                className="flex-1 h-2 bg-[#E2E4E0] rounded-lg appearance-none cursor-pointer accent-[#2B4C7E]"
              />
              <input
                id="time-input"
                type="number"
                min={5}
                max={120}
                value={timeAvailable || ''}
                onChange={(e) => {
                  const val = parseInt(e.target.value, 10);
                  onTimeAvailableChange(Number.isNaN(val) ? 0 : val);
                }}
                className="w-24 min-h-[48px] px-3 py-2 text-center font-mono tabular-nums text-base sm:text-lg bg-[#FAFBF9] border border-[#D4D7D2] rounded-lg text-[#181A1B] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#2B4C7E]"
              />
            </div>
            <div className="flex flex-wrap gap-2 pt-1">
              {[15, 30, 45, 60, 90].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => onTimeAvailableChange(preset)}
                  className={`min-h-[36px] px-3 py-1 text-sm font-mono tabular-nums rounded-md border transition-colors cursor-pointer ${
                    timeAvailable === preset
                      ? 'bg-[#2B4C7E] text-white border-[#2B4C7E]'
                      : 'bg-[#FAFBF9] text-[#525860] border-[#E2E4E0] hover:border-[#2B4C7E] hover:text-[#181A1B]'
                  }`}
                >
                  {preset}m
                </button>
              ))}
            </div>
          </div>
        </div>

        <hr className="border-[#E2E4E0]" />

        {/* Trouble spots */}
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h3 className="text-lg font-semibold text-[#181A1B]">
                Trouble spots <span className="text-[#2B4C7E] text-base font-medium">(at least one required)</span>
              </h3>
              <p className="text-sm text-[#525860] mt-0.5">
                Include bar numbers and describe what happens when you play them.
              </p>
            </div>
            <button
              type="button"
              onClick={onAddSpot}
              className="min-h-[44px] px-4 py-2 text-sm font-semibold text-[#2B4C7E] bg-[#EDF2F8] hover:bg-[#DFE8F4] rounded-lg transition-colors flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>Add trouble spot</span>
            </button>
          </div>

          <div className="space-y-4">
            {troubleSpots.map((spot, idx) => (
              <div
                key={spot.id}
                className="bg-[#FAFBF9] border border-[#E2E4E0] rounded-xl p-5 space-y-4"
              >
                <div className="flex items-center justify-between gap-3">
                  <span className="text-sm font-semibold text-[#181A1B]">
                    Trouble spot {idx + 1}
                  </span>
                  <button
                    type="button"
                    onClick={() => onRemoveSpot(spot.id)}
                    disabled={troubleSpots.length <= 1}
                    aria-label={`Remove trouble spot ${idx + 1}`}
                    className="min-h-[40px] px-3 py-1.5 text-sm font-medium text-[#525860] hover:text-[#B91C1C] hover:bg-[#FEF2F2] disabled:opacity-35 disabled:hover:bg-transparent disabled:hover:text-[#525860] disabled:cursor-not-allowed rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" aria-hidden="true" />
                    <span>Remove</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
                  <div className="sm:col-span-3 space-y-1.5">
                    <label
                      htmlFor={`bars-from-${spot.id}`}
                      className="block text-sm font-medium text-[#181A1B]"
                    >
                      Bars from <span className="text-[#2B4C7E]">*</span>
                    </label>
                    <input
                      id={`bars-from-${spot.id}`}
                      type="text"
                      value={spot.barsFrom}
                      onChange={(e) => onUpdateSpot(spot.id, 'barsFrom', e.target.value)}
                      placeholder="e.g. 12"
                      className="w-full min-h-[46px] px-3.5 py-2.5 font-mono tabular-nums text-base bg-white border border-[#D4D7D2] rounded-lg text-[#181A1B] placeholder:text-[#7B838D] focus:outline-none focus:ring-2 focus:ring-[#2B4C7E]"
                    />
                  </div>

                  <div className="sm:col-span-3 space-y-1.5">
                    <label
                      htmlFor={`bars-to-${spot.id}`}
                      className="block text-sm font-medium text-[#181A1B]"
                    >
                      Bars to <span className="text-[#2B4C7E]">*</span>
                    </label>
                    <input
                      id={`bars-to-${spot.id}`}
                      type="text"
                      value={spot.barsTo}
                      onChange={(e) => onUpdateSpot(spot.id, 'barsTo', e.target.value)}
                      placeholder="e.g. 16"
                      className="w-full min-h-[46px] px-3.5 py-2.5 font-mono tabular-nums text-base bg-white border border-[#D4D7D2] rounded-lg text-[#181A1B] placeholder:text-[#7B838D] focus:outline-none focus:ring-2 focus:ring-[#2B4C7E]"
                    />
                  </div>

                  <div className="sm:col-span-3 space-y-1.5">
                    <label
                      htmlFor={`current-tempo-${spot.id}`}
                      className="block text-sm font-medium text-[#525860]"
                    >
                      Current tempo (optional)
                    </label>
                    <input
                      id={`current-tempo-${spot.id}`}
                      type="text"
                      value={spot.currentTempo}
                      onChange={(e) => onUpdateSpot(spot.id, 'currentTempo', e.target.value)}
                      placeholder="e.g. 56 bpm"
                      className="w-full min-h-[46px] px-3.5 py-2.5 font-mono tabular-nums text-base bg-white border border-[#D4D7D2] rounded-lg text-[#181A1B] placeholder:text-[#7B838D] focus:outline-none focus:ring-2 focus:ring-[#2B4C7E]"
                    />
                  </div>

                  <div className="sm:col-span-3 space-y-1.5">
                    <label
                      htmlFor={`target-tempo-${spot.id}`}
                      className="block text-sm font-medium text-[#525860]"
                    >
                      Target tempo (optional)
                    </label>
                    <input
                      id={`target-tempo-${spot.id}`}
                      type="text"
                      value={spot.targetTempo}
                      onChange={(e) => onUpdateSpot(spot.id, 'targetTempo', e.target.value)}
                      placeholder="e.g. 88 bpm"
                      className="w-full min-h-[46px] px-3.5 py-2.5 font-mono tabular-nums text-base bg-white border border-[#D4D7D2] rounded-lg text-[#181A1B] placeholder:text-[#7B838D] focus:outline-none focus:ring-2 focus:ring-[#2B4C7E]"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor={`what-wrong-${spot.id}`}
                    className="block text-sm font-medium text-[#181A1B]"
                  >
                    What goes wrong <span className="text-[#2B4C7E]">*</span>
                  </label>
                  <input
                    id={`what-wrong-${spot.id}`}
                    type="text"
                    value={spot.whatGoesWrong}
                    onChange={(e) => onUpdateSpot(spot.id, 'whatGoesWrong', e.target.value)}
                    placeholder="e.g. Left hand stumbles on the thumb crossing and hands drift out of sync"
                    className="w-full min-h-[46px] px-3.5 py-2.5 text-base bg-white border border-[#D4D7D2] rounded-lg text-[#181A1B] placeholder:text-[#7B838D] focus:outline-none focus:ring-2 focus:ring-[#2B4C7E]"
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        <hr className="border-[#E2E4E0]" />

        {/* Teacher's instructions */}
        <div className="space-y-2">
          <label htmlFor="teacher-instructions" className="block text-base font-semibold text-[#181A1B]">
            Teacher&apos;s instructions <span className="text-sm font-normal text-[#525860]">(optional — always takes priority)</span>
          </label>
          <textarea
            id="teacher-instructions"
            rows={2}
            value={teacherInstructions}
            onChange={(e) => onTeacherInstructionsChange(e.target.value)}
            placeholder="e.g. Keep the fingerings pencilled in bar 14, or lesson is this Thursday"
            className="w-full px-4 py-3 text-base bg-[#FAFBF9] border border-[#D4D7D2] rounded-lg text-[#181A1B] placeholder:text-[#7B838D] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#2B4C7E]"
          />
        </div>

        {/* Submit row + Missing fields indicator */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-2">
          <div className="text-sm text-[#525860]" aria-live="polite">
            {missingFields.length > 0 ? (
              <div className="flex items-start gap-2 text-[#525860]">
                <AlertCircle className="w-4 h-4 text-[#2B4C7E] shrink-0 mt-0.5" aria-hidden="true" />
                <span>
                  <strong className="font-semibold text-[#181A1B]">Missing: </strong>
                  {missingFields.join(' · ')}
                </span>
              </div>
            ) : (
              <span>Ready to build a {timeAvailable}-minute plan.</span>
            )}
          </div>

          <button
            type="button"
            disabled={!canSubmit}
            onClick={onSubmitPlan}
            className="min-h-[52px] px-8 py-3.5 bg-[#2B4C7E] text-white font-semibold text-base sm:text-lg rounded-lg hover:bg-[#1F3A63] disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {isLoading ? 'Planning session... (this can take up to a minute)' : 'Make my plan'}
          </button>
        </div>
      </div>
    </section>
  );
};
