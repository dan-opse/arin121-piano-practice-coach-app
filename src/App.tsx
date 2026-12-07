import React, { useEffect, useRef, useState } from 'react';
import { AlertTriangle, RotateCcw, Send, X } from 'lucide-react';
import { StageSetup } from './components/StageSetup';
import { PracticeBlockCard } from './components/PracticeBlockCard';
import { StageReview } from './components/StageReview';
import { metronome, playCompletionChime } from './utils/audio';
import {
  isSafetyResponse,
  looksLikePlanWithoutBlocks,
  mentionsPainOrDiscomfort,
  parsePlanResponse,
  parseReviewResponse,
  stripMarkdownPreserveLayout,
} from './utils/parser';
import type {
  BlockReportInput,
  ChatMessage,
  ParsedPlan,
  ParsedReview,
  SessionStage,
  TroubleSpotInput,
} from './types/coach';

function createEmptySpot(): TroubleSpotInput {
  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    barsFrom: '',
    barsTo: '',
    whatGoesWrong: '',
    currentTempo: '',
    targetTempo: '',
  };
}

export default function App() {
  // Stage 1 setup state (in memory only)
  const [piece, setPiece] = useState('');
  const [timeAvailable, setTimeAvailable] = useState(30);
  const [troubleSpots, setTroubleSpots] = useState<TroubleSpotInput[]>(() => [createEmptySpot()]);
  const [teacherInstructions, setTeacherInstructions] = useState('');
  const [setupCollapsed, setSetupCollapsed] = useState(false);

  // Conversation & workflow state (in memory only)
  const [stage, setStage] = useState<SessionStage>('setup');
  const [history, setHistory] = useState<ChatMessage[]>([]);
  const [clarifyingQuestion, setClarifyingQuestion] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Stage 2 practise state
  const [plan, setPlan] = useState<ParsedPlan | null>(null);
  const [fallbackPlanText, setFallbackPlanText] = useState<string | null>(null);
  const [activeBlockIndex, setActiveBlockIndex] = useState(0);
  const [secondsRemaining, setSecondsRemaining] = useState(0);
  const [isTimerRunning, setIsTimerRunning] = useState(false);
  const [completedBlocks, setCompletedBlocks] = useState<Record<number, boolean>>({});
  const [metronomeBlockNumber, setMetronomeBlockNumber] = useState<number | null>(null);

  // Change plan inline state
  const [showChangePlan, setShowChangePlan] = useState(false);
  const [changePlanInput, setChangePlanInput] = useState('');

  // Stage 3 report & review state
  const [reports, setReports] = useState<Record<number, BlockReportInput>>({});
  const [review, setReview] = useState<ParsedReview | null>(null);
  const [nextSessionPrompt, setNextSessionPrompt] = useState<string | null>(null);
  const [nextSessionReply, setNextSessionReply] = useState('');

  // Safety stop state
  const [safetyMessage, setSafetyMessage] = useState<string | null>(null);

  const reviewSectionRef = useRef<HTMLDivElement | null>(null);
  const planSectionRef = useRef<HTMLDivElement | null>(null);

  // Stop audio on unmount
  useEffect(() => {
    return () => {
      metronome.stop();
    };
  }, []);

  // Countdown timer effect
  useEffect(() => {
    if (!isTimerRunning || stage !== 'practise' || !plan) return;

    const intervalId = window.setInterval(() => {
      setSecondsRemaining((prev) => {
        if (prev <= 1) {
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => {
      window.clearInterval(intervalId);
    };
  }, [isTimerRunning, stage, plan]);

  // Handle timer reaching zero: chime + move to next card
  useEffect(() => {
    if (!isTimerRunning || secondsRemaining !== 0 || stage !== 'practise' || !plan) return;

    const currentBlock = plan.blocks[activeBlockIndex];
    if (!currentBlock) return;

    playCompletionChime();
    metronome.stop();
    setMetronomeBlockNumber(null);
    setIsTimerRunning(false);
    setCompletedBlocks((prev) => ({ ...prev, [currentBlock.blockNumber]: true }));

    if (activeBlockIndex + 1 < plan.blocks.length) {
      const nextIndex = activeBlockIndex + 1;
      const nextBlock = plan.blocks[nextIndex];
      setActiveBlockIndex(nextIndex);
      setSecondsRemaining(nextBlock.minutes * 60);
    }
  }, [secondsRemaining, isTimerRunning, stage, plan, activeBlockIndex]);

  const stopAllAudioAndTimer = () => {
    setIsTimerRunning(false);
    metronome.stop();
    setMetronomeBlockNumber(null);
  };

  async function callCoachApi(
    message: string,
    currentHistory: ChatMessage[],
    expectedMinutes?: number,
  ): Promise<string> {
    const res = await fetch('/api/coach', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        history: currentHistory,
        message,
        expectedMinutes,
      }),
    });

    const data = (await res.json()) as { reply?: string; error?: string };
    if (!res.ok || !data.reply) {
      throw new Error(data.error || 'Could not reach the practice coach.');
    }
    return data.reply;
  }

  const applyNewPlan = (parsed: ParsedPlan) => {
    stopAllAudioAndTimer();
    setPlan(parsed);
    setFallbackPlanText(null);
    setClarifyingQuestion(null);
    setReview(null);
    setNextSessionPrompt(null);
    setShowChangePlan(false);
    setChangePlanInput('');
    setSetupCollapsed(true);
    setActiveBlockIndex(0);
    setSecondsRemaining((parsed.blocks[0]?.minutes ?? 5) * 60);
    setCompletedBlocks({});
    setReports({});
    setStage('practise');
    window.setTimeout(() => {
      planSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  };

  const applyFallbackPlan = (rawReply: string) => {
    stopAllAudioAndTimer();
    setPlan(null);
    setFallbackPlanText(stripMarkdownPreserveLayout(rawReply));
    setClarifyingQuestion(null);
    setReview(null);
    setNextSessionPrompt(null);
    setShowChangePlan(false);
    setChangePlanInput('');
    setSetupCollapsed(true);
    setStage('practise');
    window.setTimeout(() => {
      planSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  };

  const handleAddSpot = () => {
    setTroubleSpots((prev) => [...prev, createEmptySpot()]);
  };

  const handleRemoveSpot = (id: string) => {
    setTroubleSpots((prev) => (prev.length <= 1 ? prev : prev.filter((s) => s.id !== id)));
  };

  const handleUpdateSpot = (id: string, field: keyof TroubleSpotInput, value: string) => {
    setTroubleSpots((prev) =>
      prev.map((spot) => (spot.id === id ? { ...spot, [field]: value } : spot)),
    );
  };

  const buildInitialPrompt = (): string => {
    const spotLines = troubleSpots.map((spot, idx) => {
      const extras: string[] = [];
      if (spot.currentTempo.trim()) extras.push(`Current tempo: ${spot.currentTempo.trim()}`);
      if (spot.targetTempo.trim()) extras.push(`Target tempo: ${spot.targetTempo.trim()}`);
      const suffix = extras.length > 0 ? ` (${extras.join(', ')})` : '';
      return `${idx + 1}. Bars ${spot.barsFrom.trim()}-${spot.barsTo.trim()}: ${spot.whatGoesWrong.trim()}${suffix}`;
    });

    const parts = [
      `Piece: ${piece.trim()}`,
      `Time available: ${timeAvailable} minutes`,
      `Trouble spots:\n${spotLines.join('\n')}`,
    ];

    if (teacherInstructions.trim()) {
      parts.push(`Teacher's instructions: ${teacherInstructions.trim()}`);
    }

    return parts.join('\n\n');
  };

  const handleSubmitSetup = async () => {
    setErrorMessage(null);
    const userMessage = buildInitialPrompt();
    const currentHistory = history;
    setIsLoading(true);

    try {
      const reply = await callCoachApi(userMessage, currentHistory, timeAvailable);
      const updatedHistory: ChatMessage[] = [
        ...currentHistory,
        { role: 'user', text: userMessage },
        { role: 'model', text: reply },
      ];
      setHistory(updatedHistory);

      if (isSafetyResponse(reply, userMessage)) {
        stopAllAudioAndTimer();
        setSafetyMessage(reply);
        setStage('safety_stop');
        return;
      }

      const parsedPlan = parsePlanResponse(reply);
      if (parsedPlan) {
        applyNewPlan(parsedPlan);
      } else if (looksLikePlanWithoutBlocks(reply)) {
        applyFallbackPlan(reply);
      } else {
        setClarifyingQuestion(stripMarkdownPreserveLayout(reply));
        setStage('setup');
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to generate your plan.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleSendClarification = async (answer: string) => {
    setErrorMessage(null);
    setIsLoading(true);
    try {
      const reply = await callCoachApi(answer, history, timeAvailable);
      const updatedHistory: ChatMessage[] = [
        ...history,
        { role: 'user', text: answer },
        { role: 'model', text: reply },
      ];
      setHistory(updatedHistory);

      if (isSafetyResponse(reply, answer)) {
        stopAllAudioAndTimer();
        setSafetyMessage(reply);
        setStage('safety_stop');
        return;
      }

      const parsedPlan = parsePlanResponse(reply);
      if (parsedPlan) {
        applyNewPlan(parsedPlan);
      } else if (looksLikePlanWithoutBlocks(reply)) {
        applyFallbackPlan(reply);
      } else {
        setClarifyingQuestion(stripMarkdownPreserveLayout(reply));
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to send your answer.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleChangePlanSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const requestText = changePlanInput.trim();
    if (!requestText || isLoading) return;

    setErrorMessage(null);
    setIsLoading(true);

    const minMatch = requestText.match(/\b(\d{1,3})\s*(?:min|minutes)\b/i);
    const nextExpectedMinutes = minMatch ? Number(minMatch[1]) : timeAvailable;
    const validExpected =
      Number.isFinite(nextExpectedMinutes) && nextExpectedMinutes >= 5 && nextExpectedMinutes <= 120
        ? nextExpectedMinutes
        : undefined;

    try {
      const reply = await callCoachApi(requestText, history, validExpected);
      const updatedHistory: ChatMessage[] = [
        ...history,
        { role: 'user', text: requestText },
        { role: 'model', text: reply },
      ];
      setHistory(updatedHistory);

      if (isSafetyResponse(reply, requestText)) {
        stopAllAudioAndTimer();
        setSafetyMessage(reply);
        setStage('safety_stop');
        return;
      }

      if (validExpected && validExpected !== timeAvailable) {
        setTimeAvailable(validExpected);
      }

      const parsedPlan = parsePlanResponse(reply);
      if (parsedPlan) {
        applyNewPlan(parsedPlan);
      } else if (looksLikePlanWithoutBlocks(reply)) {
        applyFallbackPlan(reply);
      } else {
        setClarifyingQuestion(stripMarkdownPreserveLayout(reply));
        setSetupCollapsed(false);
        setStage('setup');
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Could not update the plan.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleReportPain = async () => {
    stopAllAudioAndTimer();
    setErrorMessage(null);
    setIsLoading(true);
    const painMessage = 'I am feeling pain or discomfort while practising.';

    try {
      const reply = await callCoachApi(painMessage, history);
      setHistory((prev) => [
        ...prev,
        { role: 'user', text: painMessage },
        { role: 'model', text: reply },
      ]);
      setSafetyMessage(reply);
      setStage('safety_stop');
    } catch (err) {
      // Even if network fails, immediately stop the session and show the safety instruction
      setSafetyMessage(
        'Stop practising right away. Rest your hands, let your teacher know, and see a health professional if the pain, numbness, or tingling continues.',
      );
      setStage('safety_stop');
      setErrorMessage(err instanceof Error ? err.message : null);
    } finally {
      setIsLoading(false);
    }
  };

  const handleFocusBlock = (index: number) => {
    if (!plan) return;
    stopAllAudioAndTimer();
    setActiveBlockIndex(index);
    setSecondsRemaining(plan.blocks[index].minutes * 60);
  };

  const handleSkipBlock = () => {
    if (!plan) return;
    const currentBlock = plan.blocks[activeBlockIndex];
    if (currentBlock) {
      setCompletedBlocks((prev) => ({ ...prev, [currentBlock.blockNumber]: true }));
    }
    stopAllAudioAndTimer();
    if (activeBlockIndex + 1 < plan.blocks.length) {
      const nextIdx = activeBlockIndex + 1;
      setActiveBlockIndex(nextIdx);
      setSecondsRemaining(plan.blocks[nextIdx].minutes * 60);
    } else {
      setSecondsRemaining(0);
    }
  };

  const handleToggleMetronome = (blockNumber: number, bpm: number | null) => {
    if (bpm === null) return;
    if (metronomeBlockNumber === blockNumber) {
      metronome.stop();
      setMetronomeBlockNumber(null);
    } else {
      metronome.start(bpm);
      setMetronomeBlockNumber(blockNumber);
    }
  };

  const handleUpdateReport = (blockNumber: number, patch: Partial<BlockReportInput>) => {
    setReports((prev) => {
      const existing = prev[blockNumber] ?? {
        outcome: null,
        tempoReached: '',
        whatWentWrong: '',
      };
      return {
        ...prev,
        [blockNumber]: { ...existing, ...patch },
      };
    });
  };

  const troubleBlocks = plan ? plan.blocks.filter((b) => !b.isWarmup && !b.isBreak) : [];
  const ratedCount = troubleBlocks.filter((b) => reports[b.blockNumber]?.outcome != null).length;
  const canSubmitReport = troubleBlocks.length > 0 && ratedCount > 0 && !isLoading;

  const handleSubmitReport = async () => {
    if (!plan || !canSubmitReport) return;

    stopAllAudioAndTimer();
    setErrorMessage(null);
    setIsLoading(true);

    const lines = troubleBlocks.map((block) => {
      const rep = reports[block.blockNumber];
      const outcomeLabel =
        rep?.outcome === 'goal_met'
          ? 'Goal met'
          : rep?.outcome === 'partly'
            ? 'Partly met'
            : rep?.outcome === 'not_yet'
              ? 'Not met'
              : 'Not reported yet';
      const details: string[] = [outcomeLabel];
      if (rep?.tempoReached.trim()) {
        details.push(`Tempo reached: ${rep.tempoReached.trim()} BPM`);
      }
      if (rep?.whatWentWrong.trim()) {
        details.push(`What went wrong: ${rep.whatWentWrong.trim()}`);
      }
      return `Block ${block.blockNumber} (${block.targetLabel}): ${details.join('. ')}`;
    });

    const reportMessage = `Here is my practice report in plan order:\n${lines.join('\n')}`;
    const hasPainMention = troubleBlocks.some((b) =>
      mentionsPainOrDiscomfort(reports[b.blockNumber]?.whatWentWrong ?? ''),
    );

    try {
      const reply = await callCoachApi(reportMessage, history);
      setHistory((prev) => [
        ...prev,
        { role: 'user', text: reportMessage },
        { role: 'model', text: reply },
      ]);

      if (hasPainMention || isSafetyResponse(reply, reportMessage)) {
        setSafetyMessage(reply);
        setStage('safety_stop');
        return;
      }

      const parsedReview = parseReviewResponse(reply);
      setReview(parsedReview);
      setStage('review');
      window.setTimeout(() => {
        reviewSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 60);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Could not submit your report.');
    } finally {
      setIsLoading(false);
    }
  };

  const handlePlanNextSession = async () => {
    setErrorMessage(null);
    setIsLoading(true);
    const nextMsg = `Please plan my next session using ${timeAvailable} minutes based on this review.`;

    try {
      const reply = await callCoachApi(nextMsg, history, timeAvailable);
      setHistory((prev) => [
        ...prev,
        { role: 'user', text: nextMsg },
        { role: 'model', text: reply },
      ]);

      if (isSafetyResponse(reply, nextMsg)) {
        stopAllAudioAndTimer();
        setSafetyMessage(reply);
        setStage('safety_stop');
        return;
      }

      const parsedPlan = parsePlanResponse(reply);
      if (parsedPlan) {
        applyNewPlan(parsedPlan);
      } else if (looksLikePlanWithoutBlocks(reply)) {
        applyFallbackPlan(reply);
      } else {
        setNextSessionPrompt(stripMarkdownPreserveLayout(reply));
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Could not plan the next session.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleNextSessionReplySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nextSessionReply.trim() || isLoading) return;

    const replyText = nextSessionReply.trim();
    setNextSessionReply('');
    setErrorMessage(null);
    setIsLoading(true);

    try {
      const reply = await callCoachApi(replyText, history, timeAvailable);
      setHistory((prev) => [
        ...prev,
        { role: 'user', text: replyText },
        { role: 'model', text: reply },
      ]);

      if (isSafetyResponse(reply, replyText)) {
        stopAllAudioAndTimer();
        setSafetyMessage(reply);
        setStage('safety_stop');
        return;
      }

      const parsedPlan = parsePlanResponse(reply);
      if (parsedPlan) {
        applyNewPlan(parsedPlan);
      } else if (looksLikePlanWithoutBlocks(reply)) {
        applyFallbackPlan(reply);
      } else {
        setNextSessionPrompt(stripMarkdownPreserveLayout(reply));
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Could not continue planning.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleNewPiece = () => {
    stopAllAudioAndTimer();
    setPiece('');
    setTimeAvailable(30);
    setTroubleSpots([createEmptySpot()]);
    setTeacherInstructions('');
    setSetupCollapsed(false);
    setStage('setup');
    setHistory([]);
    setClarifyingQuestion(null);
    setErrorMessage(null);
    setPlan(null);
    setFallbackPlanText(null);
    setActiveBlockIndex(0);
    setSecondsRemaining(0);
    setCompletedBlocks({});
    setShowChangePlan(false);
    setChangePlanInput('');
    setReports({});
    setReview(null);
    setNextSessionPrompt(null);
    setNextSessionReply('');
    setSafetyMessage(null);
  };

  const totalPlanMinutes = plan ? plan.blocks.reduce((acc, b) => acc + b.minutes, 0) : 0;

  return (
    <div className="min-h-screen bg-[#F7F7F5] text-[#181A1B] flex flex-col">
      {/* Top Bar (3-zone contract) */}
      <header className="bg-white border-b border-[#E2E4E0]">
        <div className="max-w-5xl mx-auto px-4 sm:px-8 py-4 flex items-center justify-between gap-6">
          <span className="font-serif text-xl sm:text-2xl font-semibold tracking-tight text-[#181A1B] whitespace-nowrap shrink-0">
            Piano Practice Coach
          </span>

          <nav aria-label="Session progress" className="hidden md:flex items-center gap-4 text-sm text-[#525860]">
            <span className={`whitespace-nowrap shrink-0 ${stage === 'setup' ? 'font-semibold text-[#2B4C7E]' : ''}`}>
              1. Set up
            </span>
            <span aria-hidden="true">·</span>
            <span className={`whitespace-nowrap shrink-0 ${stage === 'practise' ? 'font-semibold text-[#2B4C7E]' : ''}`}>
              2. Practise
            </span>
            <span aria-hidden="true">·</span>
            <span
              className={`whitespace-nowrap shrink-0 ${
                stage === 'review' || stage === 'finished' ? 'font-semibold text-[#2B4C7E]' : ''
              }`}
            >
              3. Report &amp; review
            </span>
          </nav>

          <div className="flex items-center shrink-0">
            {stage !== 'setup' || history.length > 0 ? (
              <button
                type="button"
                onClick={handleNewPiece}
                className="min-h-[44px] px-4 py-2 text-sm font-semibold text-[#181A1B] border border-[#D4D7D2] rounded-lg hover:bg-[#FAFBF9] transition-colors flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" aria-hidden="true" />
                <span>New piece</span>
              </button>
            ) : (
              <span className="text-sm text-[#525860] whitespace-nowrap shrink-0">RCM Levels 5–10</span>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-8 py-8 sm:py-10 space-y-10">
        {errorMessage && (
          <div
            role="alert"
            className="bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B] rounded-xl px-5 py-4 flex items-start justify-between gap-4"
          >
            <p className="text-base leading-relaxed">{errorMessage}</p>
            <button
              type="button"
              onClick={() => setErrorMessage(null)}
              aria-label="Dismiss error"
              className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg hover:bg-[#FEE2E2] shrink-0 cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        )}

        {/* Safety Stop Panel */}
        {stage === 'safety_stop' && safetyMessage && (
          <section
            role="alert"
            aria-label="Safety stop"
            className="bg-[#FEF2F2] border border-[#FCA5A5] rounded-xl p-6 sm:p-8 space-y-5"
          >
            <div className="flex items-start gap-3.5">
              <AlertTriangle className="w-7 h-7 text-[#B91C1C] shrink-0 mt-0.5" aria-hidden="true" />
              <div className="space-y-2">
                <h2 className="font-serif text-2xl sm:text-3xl font-semibold text-[#7F1D1D]">
                  Session stopped for your safety
                </h2>
                <p className="text-base sm:text-lg text-[#181A1B] leading-relaxed whitespace-pre-line">
                  {safetyMessage}
                </p>
              </div>
            </div>

            <div className="pt-2">
              <button
                type="button"
                onClick={handleNewPiece}
                className="min-h-[48px] px-6 py-3 bg-[#181A1B] text-white font-semibold text-base rounded-lg hover:bg-[#333638] transition-colors cursor-pointer"
              >
                Start a fresh session later
              </button>
            </div>
          </section>
        )}

        {/* Stage 1: Setup */}
        {stage !== 'safety_stop' && (
          <StageSetup
            piece={piece}
            onPieceChange={setPiece}
            timeAvailable={timeAvailable}
            onTimeAvailableChange={setTimeAvailable}
            troubleSpots={troubleSpots}
            onAddSpot={handleAddSpot}
            onRemoveSpot={handleRemoveSpot}
            onUpdateSpot={handleUpdateSpot}
            teacherInstructions={teacherInstructions}
            onTeacherInstructionsChange={setTeacherInstructions}
            clarifyingQuestion={clarifyingQuestion}
            onSendClarification={handleSendClarification}
            onSubmitPlan={handleSubmitSetup}
            isLoading={isLoading}
            isCollapsed={setupCollapsed}
            onToggleCollapse={() => setSetupCollapsed((prev) => !prev)}
          />
        )}

        {/* Stage 2: Practise (and inline Stage 3 block report forms) */}
        {(plan || fallbackPlanText) && stage !== 'safety_stop' && stage !== 'finished' && (
          <section ref={planSectionRef} aria-label="Stage 2: Practise" className="space-y-6 pt-2">
            {/* Soft banner if AI opened with a note before diagnosis (e.g. Level > 10 or ache reminder) */}
            {plan?.openingNote && (
              <div
                role="note"
                className="bg-[#EDF2F8] border border-[#2B4C7E]/25 rounded-xl px-6 py-4 text-base text-[#181A1B] leading-relaxed"
              >
                {plan.openingNote}
              </div>
            )}

            {/* Diagnosis */}
            {plan && plan.diagnosisLines.length > 0 && (
              <div className="bg-white border border-[#E2E4E0] rounded-xl p-6 space-y-3">
                <h2 className="text-base font-semibold text-[#2B4C7E]">Diagnosis</h2>
                <ul className="space-y-2 text-base sm:text-lg text-[#181A1B] leading-relaxed">
                  {plan.diagnosisLines.map((line, idx) => (
                    <li key={idx}>{line}</li>
                  ))}
                </ul>
              </div>
            )}

            {/* Plan Header + Change plan link */}
            <div className="flex flex-wrap items-baseline justify-between gap-4 pt-2">
              <div>
                <p className="text-sm font-medium text-[#2B4C7E]">Stage 2 of 3</p>
                <h2 className="font-serif text-2xl sm:text-3xl font-semibold text-[#181A1B] mt-1">
                  {plan ? `Your ${totalPlanMinutes}-minute practice plan` : 'Your practice plan'}
                </h2>
              </div>

              <button
                type="button"
                onClick={() => setShowChangePlan((prev) => !prev)}
                className="min-h-[44px] px-3 py-2 text-sm sm:text-base font-medium text-[#2B4C7E] underline underline-offset-4 hover:text-[#1F3A63] cursor-pointer"
              >
                {showChangePlan ? 'Cancel plan change' : 'Change plan'}
              </button>
            </div>

            {/* Inline Change plan request */}
            {showChangePlan && (
              <form
                onSubmit={handleChangePlanSubmit}
                className="bg-white border border-[#2B4C7E]/35 rounded-xl p-5 space-y-3"
              >
                <label htmlFor="change-plan-input" className="block text-base font-semibold text-[#181A1B]">
                  What would you like to adjust?
                </label>
                <div className="flex flex-col sm:flex-row gap-3">
                  <input
                    id="change-plan-input"
                    type="text"
                    value={changePlanInput}
                    onChange={(e) => setChangePlanInput(e.target.value)}
                    placeholder="e.g. I only have 20 minutes now, or focus on bars 24-28 instead"
                    className="flex-1 min-h-[48px] px-4 py-3 text-base bg-[#FAFBF9] border border-[#D4D7D2] rounded-lg text-[#181A1B] placeholder:text-[#7B838D] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#2B4C7E]"
                    disabled={isLoading}
                  />
                  <button
                    type="submit"
                    disabled={!changePlanInput.trim() || isLoading}
                    className="min-h-[48px] px-6 py-3 bg-[#2B4C7E] text-white font-semibold text-base rounded-lg hover:bg-[#1F3A63] disabled:opacity-45 transition-colors flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Send className="w-4 h-4" aria-hidden="true" />
                    <span>{isLoading ? 'Updating...' : 'Update plan'}</span>
                  </button>
                </div>
              </form>
            )}

            {/* Fallback plain-text plan when blocks could not be laid out as cards */}
            {!plan && fallbackPlanText && (
              <div className="bg-white border border-[#E2E4E0] rounded-xl p-6 sm:p-8 space-y-4">
                <p className="text-sm font-medium text-[#525860]">
                  Could not lay this out as cards
                </p>
                <p className="text-base sm:text-lg text-[#181A1B] leading-relaxed whitespace-pre-line">
                  {fallbackPlanText}
                </p>
                <div className="pt-4 border-t border-[#E2E4E0] flex flex-wrap items-center justify-between gap-3">
                  <button
                    type="button"
                    disabled={isLoading}
                    onClick={handleReportPain}
                    className="min-h-[44px] px-4 py-2 text-sm font-medium text-[#991B1B] bg-[#FEF2F2] hover:bg-[#FEE2E2] border border-[#FECACA] rounded-lg transition-colors cursor-pointer disabled:opacity-50"
                  >
                    I have pain or discomfort
                  </button>
                </div>
              </div>
            )}

            {/* Block cards */}
            {plan && (
              <div className="space-y-5">
                {plan.blocks.map((block, idx) => (
                  <PracticeBlockCard
                    key={`${block.blockNumber}-${idx}`}
                    block={block}
                    isActive={idx === activeBlockIndex}
                    isCompleted={Boolean(completedBlocks[block.blockNumber])}
                    secondsRemaining={
                      idx === activeBlockIndex ? secondsRemaining : block.minutes * 60
                    }
                    isTimerRunning={idx === activeBlockIndex && isTimerRunning}
                    isMetronomePlaying={metronomeBlockNumber === block.blockNumber}
                    report={reports[block.blockNumber]}
                    showReportForm={stage === 'practise' || stage === 'review'}
                    isReportLocked={stage === 'review'}
                    isSubmittingPain={isLoading}
                    onStartTimer={() => setIsTimerRunning(true)}
                    onPauseTimer={() => setIsTimerRunning(false)}
                    onSkipBlock={handleSkipBlock}
                    onFocusBlock={() => handleFocusBlock(idx)}
                    onToggleMetronome={() => handleToggleMetronome(block.blockNumber, block.bpm)}
                    onReportPain={handleReportPain}
                    onUpdateReport={(patch) => handleUpdateReport(block.blockNumber, patch)}
                  />
                ))}
              </div>
            )}

            {/* Tempo route progress line under cards */}
            {plan?.tempoRoute && (
              <div className="bg-white border border-[#E2E4E0] rounded-xl px-6 py-4 text-base text-[#181A1B]">
                <span className="font-semibold text-[#2B4C7E]">Tempo route: </span>
                <span className="font-mono tabular-nums">{plan.tempoRoute}</span>
              </div>
            )}

            {/* Stage 3 Submit report bar */}
            {plan && stage === 'practise' && troubleBlocks.length > 0 && (
              <section
                aria-label="Stage 3: Submit practice report"
                className="bg-white border border-[#E2E4E0] rounded-xl p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="space-y-1">
                  <p className="text-sm font-medium text-[#2B4C7E]">Stage 3 of 3</p>
                  <h3 className="font-serif text-xl sm:text-2xl font-semibold text-[#181A1B]">
                    Finished practising? Submit your report
                  </h3>
                  <p className="text-sm sm:text-base text-[#525860]">
                    {ratedCount} of {troubleBlocks.length}{' '}
                    {troubleBlocks.length === 1 ? 'trouble-spot block' : 'trouble-spot blocks'} rated above.
                  </p>
                </div>

                <button
                  type="button"
                  disabled={!canSubmitReport}
                  onClick={handleSubmitReport}
                  className="min-h-[52px] px-8 py-3.5 bg-[#2B4C7E] text-white font-semibold text-base sm:text-lg rounded-lg hover:bg-[#1F3A63] disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {isLoading ? 'Reviewing report...' : 'Submit report'}
                </button>
              </section>
            )}
          </section>
        )}

        {/* Stage 3: Review Panel (visually separate below the cards) */}
        {review && plan && (stage === 'review' || stage === 'finished') && (
          <div ref={reviewSectionRef} className="space-y-6 pt-2">
            <StageReview
              piece={piece}
              timeAvailable={timeAvailable}
              review={review}
              blocks={plan.blocks}
              reports={reports}
              isFinished={stage === 'finished'}
              isLoading={isLoading}
              onPlanNextSession={handlePlanNextSession}
              onNewPiece={handleNewPiece}
              onFinish={() => {
                stopAllAudioAndTimer();
                setStage('finished');
              }}
            />

            {nextSessionPrompt && stage === 'review' && (
              <form
                onSubmit={handleNextSessionReplySubmit}
                className="bg-[#EDF2F8] border border-[#2B4C7E]/30 rounded-xl p-6 space-y-4"
              >
                <p className="text-base sm:text-lg text-[#181A1B] leading-relaxed whitespace-pre-line">
                  {nextSessionPrompt}
                </p>
                <div className="flex flex-col sm:flex-row gap-3">
                  <input
                    type="text"
                    value={nextSessionReply}
                    onChange={(e) => setNextSessionReply(e.target.value)}
                    placeholder="Reply to plan your next session..."
                    className="flex-1 min-h-[48px] px-4 py-3 text-base bg-white border border-[#CBD2D9] rounded-lg text-[#181A1B] focus:outline-none focus:ring-2 focus:ring-[#2B4C7E]"
                    disabled={isLoading}
                  />
                  <button
                    type="submit"
                    disabled={!nextSessionReply.trim() || isLoading}
                    className="min-h-[48px] px-6 py-3 bg-[#2B4C7E] text-white font-semibold text-base rounded-lg hover:bg-[#1F3A63] disabled:opacity-45 transition-colors flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Send className="w-4 h-4" aria-hidden="true" />
                    <span>Send</span>
                  </button>
                </div>
              </form>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
