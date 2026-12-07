export interface TroubleSpotInput {
  id: string;
  barsFrom: string;
  barsTo: string;
  whatGoesWrong: string;
  currentTempo: string;
  targetTempo: string;
}

export interface ChatMessage {
  role: 'user' | 'model';
  text: string;
}

export interface PracticeBlock {
  blockNumber: number;
  minutes: number;
  targetLabel: string;
  method: string;
  tempo: string;
  bpm: number | null;
  goal: string;
  isWarmup: boolean;
  isBreak: boolean;
}

export interface ParsedPlan {
  openingNote: string | null;
  diagnosisLines: string[];
  blocks: PracticeBlock[];
  tempoRoute: string | null;
  closingNote: string | null;
  rawText: string;
}

export type BlockOutcome = 'goal_met' | 'partly' | 'not_yet';

export interface BlockReportInput {
  outcome: BlockOutcome | null;
  tempoReached: string;
  whatWentWrong: string;
}

export interface ReviewBlockSection {
  title: string;
  body: string;
}

export interface ParsedReview {
  introNote: string | null;
  blockSections: ReviewBlockSection[];
  tempoRoute: string | null;
  nextSessionFocus: string[];
  closingNote: string | null;
  rawText: string;
}

export type SessionStage = 'setup' | 'practise' | 'review' | 'safety_stop' | 'finished';
