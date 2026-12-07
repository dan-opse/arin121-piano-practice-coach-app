import type { ParsedPlan, ParsedReview, PracticeBlock, ReviewBlockSection } from '../types/coach';

function stripInlineMarkdown(text: string): string {
  return text
    .replace(/\*\*/g, '')
    .replace(/__/g, '')
    .replace(/`([^`]*)`/g, '$1')
    .replace(/\*([^*\n]+)\*/g, '$1')
    .replace(/(^|\s)_([^_\n]+)_(\s|$|[.,:;!?])/g, '$1$2$3')
    .replace(/\*/g, '')
    .trim();
}

function cleanLine(line: string): string {
  const trimmed = line.trim();
  if (!trimmed || /^[-_*]{3,}$/.test(trimmed)) {
    return '';
  }

  const withoutPrefix = trimmed
    .replace(/^>\s*/, '')
    .replace(/^#{1,6}\s*/, '')
    .replace(/^[-*•+]\s+/, '');

  return stripInlineMarkdown(withoutPrefix).replace(/\s+/g, ' ').trim();
}

export function stripMarkdownPreserveLayout(rawText: string): string {
  return rawText
    .split(/\r?\n/)
    .map((line) => {
      const trimmed = line.trim();
      if (!trimmed) return '';
      if (/^[-_*]{3,}$/.test(trimmed)) return '';
      const headingOrQuoteStripped = trimmed
        .replace(/^>\s*/, '')
        .replace(/^#{1,6}\s*/, '');
      const bulletMatch = headingOrQuoteStripped.match(/^([-*•+])\s+(.+)$/);
      if (bulletMatch) {
        return `- ${stripInlineMarkdown(bulletMatch[2])}`;
      }
      return stripInlineMarkdown(headingOrQuoteStripped);
    })
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function parseTempoBpm(tempoText: string): number | null {
  if (!tempoText) return null;
  const cleaned = tempoText.toLowerCase();
  if (cleaned.includes('n/a') || cleaned.includes('unmetered') || cleaned.includes('no metronome')) {
    return null;
  }

  // e.g. "quarter = 52", "♩ = 60", "eighth note = 88", "= 52-60"
  const eqMatch = cleaned.match(/=\s*(\d{2,3})/);
  if (eqMatch) {
    const val = Number(eqMatch[1]);
    if (val >= 20 && val <= 260) return val;
  }

  // e.g. "52 bpm", "60-68 bpm"
  const bpmMatch = cleaned.match(/(\d{2,3})(?:\s*[-–—to]+\s*\d{2,3})?\s*bpm/);
  if (bpmMatch) {
    const val = Number(bpmMatch[1]);
    if (val >= 20 && val <= 260) return val;
  }

  // Fallback: any 2-3 digit number between 30 and 220
  const numMatch = cleaned.match(/\b(\d{2,3})\b/);
  if (numMatch) {
    const val = Number(numMatch[1]);
    if (val >= 30 && val <= 220) return val;
  }

  return null;
}

export function mentionsPainOrDiscomfort(text: string): boolean {
  const lower = text.toLowerCase();
  return /\b(pain|painful|ache|aching|aches|hurt|hurts|hurting|numb|numbness|tingle|tingling|discomfort|sore|soreness|cramp|cramping|strain|strained|tendonitis|tendinitis|injury)\b/.test(
    lower,
  );
}

export function isSafetyResponse(reply: string, userMessage?: string): boolean {
  const plan = parsePlanResponse(reply);
  if (plan && plan.blocks.length > 0) {
    return false;
  }
  const review = parseReviewResponse(reply);
  if (review && (review.blockSections.length > 0 || review.nextSessionFocus.length > 0)) {
    return false;
  }

  const lower = reply.toLowerCase();
  const mentionsStopAndCare =
    (lower.includes('rest') || lower.includes('stop')) &&
    (lower.includes('teacher') || lower.includes('health professional') || lower.includes('doctor'));

  if (mentionsStopAndCare) return true;
  if (userMessage && mentionsPainOrDiscomfort(userMessage) && (lower.includes('rest') || lower.includes('stop'))) {
    return true;
  }

  return false;
}

function matchBlockHeader(cleaned: string): {
  blockNumber: number;
  minutes: number;
  targetLabel: string;
} | null {
  // Primary: "Block 1 - 4 min - Warm-up" or "1. Block 2 – 12 minutes – Bars 1-8" or "Block 1 (4 min) - Warm-up"
  const primary = cleaned.match(
    /^(?:\d+\.\s*)?Block\s+(\d+)\s*(?:[-–—:]|\()\s*(\d+)\s*min(?:ute)?s?\)?(?:\s*(?:[-–—:]\s*)?(.+))?$/i,
  );
  if (primary) {
    return {
      blockNumber: Number(primary[1]),
      minutes: Number(primary[2]),
      targetLabel: (primary[3] ?? '').trim() || 'Practice block',
    };
  }

  // Alternate: "Block 1 - Warm-up (4 min)" or "Block 2: Bars 1-8 (12 min)"
  const alt = cleaned.match(
    /^(?:\d+\.\s*)?Block\s+(\d+)\s*[-–—:]\s*(.+?)\s*\(\s*(\d+)\s*min(?:ute)?s?\s*\)\s*$/i,
  );
  if (alt) {
    return {
      blockNumber: Number(alt[1]),
      minutes: Number(alt[3]),
      targetLabel: alt[2].trim() || 'Practice block',
    };
  }

  return null;
}

export function looksLikePlanWithoutBlocks(rawText: string): boolean {
  const cleanedLines = rawText.split(/\r?\n/).map(cleanLine).filter(Boolean);
  const hasDiagnosis = cleanedLines.some((l) => /^Diagnosis(?:\s*[:\-–—]|\s*$)/i.test(l));
  const hasPlan = cleanedLines.some((l) => /^Plan(?:\s*[:\-–—]|\s*$)/i.test(l));
  const hasBlock = cleanedLines.some((l) => /^(?:\d+\.\s*)?Block\s+\d+\b/i.test(l));
  const hasMethod = cleanedLines.some((l) => /^Method\s*[:\-–—]/i.test(l));
  const hasTempo = cleanedLines.some((l) => /^Tempo\s*[:\-–—]/i.test(l));
  const hasGoal = cleanedLines.some((l) => /^Goal\s*[:\-–—]/i.test(l));

  const fieldCount = Number(hasMethod) + Number(hasTempo) + Number(hasGoal);
  return hasPlan || hasBlock || (hasDiagnosis && fieldCount >= 1) || fieldCount >= 2;
}

export function parsePlanResponse(rawText: string): ParsedPlan | null {
  const lines = rawText.split(/\r?\n/);

  let firstBlockLineIdx = -1;
  let diagnosisIdx = -1;
  let planIdx = -1;

  for (let i = 0; i < lines.length; i += 1) {
    const cleaned = cleanLine(lines[i]);
    if (!cleaned) continue;

    if (diagnosisIdx === -1 && /^Diagnosis(?:\s*[:\-–—]\s*.*|\s*$)/i.test(cleaned)) {
      diagnosisIdx = i;
    }
    if (planIdx === -1 && /^Plan(?:\s*[:\-–—]\s*.*|\s*$)/i.test(cleaned)) {
      planIdx = i;
    }
    if (firstBlockLineIdx === -1 && matchBlockHeader(cleaned) !== null) {
      firstBlockLineIdx = i;
    }
  }

  if (firstBlockLineIdx === -1) {
    return null;
  }

  // Only text before the Diagnosis goes in the opening banner
  let openingNote: string | null = null;
  if (diagnosisIdx > 0) {
    const openingLines = lines
      .slice(0, diagnosisIdx)
      .map(cleanLine)
      .filter((l) => l.length > 0);
    if (openingLines.length > 0) {
      openingNote = openingLines.join(' ');
    }
  }

  const diagnosisLines: string[] = [];
  if (diagnosisIdx !== -1) {
    const diagEnd = planIdx !== -1 && planIdx > diagnosisIdx ? planIdx : firstBlockLineIdx;
    const firstDiagRest = cleanLine(lines[diagnosisIdx])
      .replace(/^Diagnosis\s*[:\-–—]?\s*/i, '')
      .trim();
    if (firstDiagRest) {
      diagnosisLines.push(firstDiagRest);
    }
    for (let i = diagnosisIdx + 1; i < diagEnd; i += 1) {
      const cleaned = cleanLine(lines[i]);
      if (cleaned && !/^Plan(?:\s*[:\-–—]|\s*$)/i.test(cleaned)) {
        diagnosisLines.push(cleaned);
      }
    }
  }

  const blocks: PracticeBlock[] = [];
  let currentBlock: PracticeBlock | null = null;
  let tempoRoute: string | null = null;
  const trailingLines: string[] = [];
  let inTrailing = false;

  for (let i = firstBlockLineIdx; i < lines.length; i += 1) {
    const cleaned = cleanLine(lines[i]);
    if (!cleaned) continue;

    const headerMatch = !inTrailing ? matchBlockHeader(cleaned) : null;
    if (headerMatch) {
      if (currentBlock) {
        blocks.push(currentBlock);
      }
      const { blockNumber, minutes, targetLabel } = headerMatch;
      const lowerTarget = targetLabel.toLowerCase();
      const isWarmup = /\bwarm[\s-]?up\b/.test(lowerTarget);
      const isBreak = /\b(break|rest|pause)\b/.test(lowerTarget);

      currentBlock = {
        blockNumber,
        minutes,
        targetLabel,
        method: '',
        tempo: '',
        bpm: null,
        goal: '',
        isWarmup,
        isBreak,
      };
      continue;
    }

    if (/^Tempo\s+route\s*[:\-–—]/i.test(cleaned)) {
      if (currentBlock) {
        blocks.push(currentBlock);
        currentBlock = null;
      }
      inTrailing = true;
      tempoRoute = cleaned.replace(/^Tempo\s+route\s*[:\-–—]\s*/i, '').trim();
      continue;
    }

    if (currentBlock && !inTrailing) {
      if (/^Method\s*[:\-–—]/i.test(cleaned)) {
        currentBlock.method = cleaned.replace(/^Method\s*[:\-–—]\s*/i, '').trim();
        if (!currentBlock.isWarmup && /\bwarm[\s-]?up\b/i.test(currentBlock.method) && currentBlock.blockNumber === 1) {
          currentBlock.isWarmup = true;
        }
        continue;
      }
      if (/^Tempo\s*[:\-–—]/i.test(cleaned)) {
        currentBlock.tempo = cleaned.replace(/^Tempo\s*[:\-–—]\s*/i, '').trim();
        currentBlock.bpm = parseTempoBpm(currentBlock.tempo);
        continue;
      }
      if (/^Goal\s*[:\-–—]/i.test(cleaned)) {
        currentBlock.goal = cleaned.replace(/^Goal\s*[:\-–—]\s*/i, '').trim();
        continue;
      }

      // If there's extra text after Goal of the last block, it's probably the closing prompt
      if (currentBlock.goal && !/^(Method|Tempo|Goal)\s*[:\-–—]/i.test(cleaned)) {
        blocks.push(currentBlock);
        currentBlock = null;
        inTrailing = true;
        trailingLines.push(cleaned);
        continue;
      }

      // Multi-line continuation of Method or Goal
      if (currentBlock.goal) {
        currentBlock.goal = `${currentBlock.goal} ${cleaned}`.trim();
      } else if (currentBlock.method) {
        currentBlock.method = `${currentBlock.method} ${cleaned}`.trim();
      }
    } else {
      trailingLines.push(cleaned);
    }
  }

  if (currentBlock) {
    blocks.push(currentBlock);
  }

  if (blocks.length === 0) {
    return null;
  }

  const closingNote = trailingLines.length > 0 ? trailingLines.join(' ') : null;

  return {
    openingNote,
    diagnosisLines,
    blocks,
    tempoRoute,
    closingNote,
    rawText,
  };
}

export function parseReviewResponse(rawText: string): ParsedReview {
  const lines = rawText.split(/\r?\n/);

  let reviewIdx = -1;
  let nextFocusIdx = -1;

  for (let i = 0; i < lines.length; i += 1) {
    const cleaned = cleanLine(lines[i]);
    if (!cleaned) continue;
    if (reviewIdx === -1 && /^Review(?:\s*[:\-–—]\s*.*|\s*$)/i.test(cleaned)) {
      reviewIdx = i;
    }
    if (nextFocusIdx === -1 && /^Next\s+session\s+focus(?:\s*[:\-–—]\s*.*|\s*$)/i.test(cleaned)) {
      nextFocusIdx = i;
    }
  }

  const startIdx = reviewIdx !== -1 ? reviewIdx : 0;
  const introLines =
    reviewIdx > 0
      ? lines
          .slice(0, reviewIdx)
          .map(cleanLine)
          .filter(Boolean)
      : [];

  const bodyEnd = nextFocusIdx !== -1 ? nextFocusIdx : lines.length;
  const bodyParagraphs: string[] = [];
  let currentPara: string[] = [];
  let tempoRoute: string | null = null;

  for (let i = startIdx; i < bodyEnd; i += 1) {
    const cleaned = cleanLine(lines[i]);

    if (i === reviewIdx) {
      const rest = cleaned.replace(/^Review\s*[:\-–—]?\s*/i, '').trim();
      if (rest) currentPara.push(rest);
      continue;
    }

    if (/^Tempo\s+route\s*[:\-–—]/i.test(cleaned)) {
      if (currentPara.length > 0) {
        bodyParagraphs.push(currentPara.join(' '));
        currentPara = [];
      }
      tempoRoute = cleaned.replace(/^Tempo\s+route\s*[:\-–—]\s*/i, '').trim();
      continue;
    }

    if (!cleaned) {
      if (currentPara.length > 0) {
        bodyParagraphs.push(currentPara.join(' '));
        currentPara = [];
      }
    } else {
      currentPara.push(cleaned);
    }
  }

  if (currentPara.length > 0) {
    bodyParagraphs.push(currentPara.join(' '));
  }

  const blockSections: ReviewBlockSection[] = bodyParagraphs.map((para, idx) => {
    const parenMatch = para.match(/^(Block\s+\d+\s*\([^)]*\))\s*[-–—:]\s*(.+)$/i);
    if (parenMatch) {
      return {
        title: parenMatch[1].trim(),
        body: parenMatch[2].trim(),
      };
    }
    const colonMatch = para.match(/^(Block\s+\d+[^:]*?)\s*:\s*(.+)$/i);
    if (colonMatch) {
      return {
        title: colonMatch[1].trim(),
        body: colonMatch[2].trim(),
      };
    }
    const dashMatch = para.match(/^(Block\s+\d+)\s*[-–—]\s*(.+)$/i);
    if (dashMatch) {
      return {
        title: dashMatch[1].trim(),
        body: dashMatch[2].trim(),
      };
    }
    return {
      title: `Block note ${idx + 1}`,
      body: para,
    };
  });

  const nextSessionFocus: string[] = [];
  const closingLines: string[] = [];

  if (nextFocusIdx !== -1) {
    const firstRest = cleanLine(lines[nextFocusIdx])
      .replace(/^Next\s+session\s+focus\s*[:\-–—]?\s*/i, '')
      .trim();
    if (firstRest) {
      nextSessionFocus.push(firstRest);
    }

    let afterFocus = false;
    for (let i = nextFocusIdx + 1; i < lines.length; i += 1) {
      const cleaned = cleanLine(lines[i]);
      if (!cleaned) {
        if (nextSessionFocus.length > 0) {
          afterFocus = true;
        }
        continue;
      }

      if (/^Tempo\s+route\s*[:\-–—]/i.test(cleaned)) {
        tempoRoute = cleaned.replace(/^Tempo\s+route\s*[:\-–—]\s*/i, '').trim();
        continue;
      }

      const rawTrimmed = lines[i].trim();
      const isBulletOrNumbered = /^[-*•+\d.]/.test(rawTrimmed);
      if (
        !afterFocus &&
        (isBulletOrNumbered || nextSessionFocus.length < 2) &&
        !/would you like|plan the next|different piece|start a new/i.test(cleaned)
      ) {
        nextSessionFocus.push(cleaned.replace(/^\d+[.)]\s*/, ''));
      } else {
        afterFocus = true;
        closingLines.push(cleaned);
      }
    }
  }

  return {
    introNote: introLines.length > 0 ? introLines.join(' ') : null,
    blockSections,
    tempoRoute,
    nextSessionFocus,
    closingNote: closingLines.length > 0 ? closingLines.join(' ') : null,
    rawText,
  };
}
