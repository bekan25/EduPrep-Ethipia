import type { Language, Lesson, PublicExamQuestion } from '../shared/types.ts';

const OFFLINE_PACKS_KEY = 'eduprep-offline-packs-v1';
const DATA_SAVER_KEY = 'eduprep-data-saver';
const DAILY_CHECKLIST_KEY = 'eduprep-daily-checklist-v1';

export interface OfflinePackRecord {
  id: string;
  type: 'subject' | 'exam';
  title: string;
  itemCount: number;
  sizeKb: number;
  downloadedAtIso: string;
  lessons?: Lesson[];
  questions?: PublicExamQuestion[];
}

export function getOfflinePacks(): Record<string, OfflinePackRecord> {
  try {
    const raw = localStorage.getItem(OFFLINE_PACKS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, OfflinePackRecord>;
    if (!parsed || typeof parsed !== 'object') return {};
    // Migrate older cached packs that may have stored answer-bearing question objects.
    const safePacks = Object.fromEntries(
      Object.entries(parsed).map(([key, pack]) => [
        key,
        {
          ...pack,
          questions: pack.questions?.map((question) => ({
            id: question.id,
            sharedContentId: question.sharedContentId,
            subjectId: question.subjectId,
            chapter: question.chapter,
            topic: question.topic,
            difficulty: question.difficulty,
            questionType: question.questionType,
            promptEn: question.promptEn,
            promptOm: question.promptOm,
            promptAm: question.promptAm,
            optionsEn: question.optionsEn,
            optionsOm: question.optionsOm,
            optionsAm: question.optionsAm,
            approvedLanguages: question.approvedLanguages,
            sourceLabel: question.sourceLabel,
          })),
        },
      ]),
    ) as Record<string, OfflinePackRecord>;
    try {
      localStorage.setItem(OFFLINE_PACKS_KEY, JSON.stringify(safePacks));
    } catch {
      // Keep the sanitized in-memory result if storage is unavailable.
    }
    return safePacks;
  } catch {
    return {};
  }
}

export function saveOfflinePack(pack: OfflinePackRecord): Record<string, OfflinePackRecord> {
  const current = getOfflinePacks();
  const next = { ...current, [pack.id]: pack };
  try {
    localStorage.setItem(OFFLINE_PACKS_KEY, JSON.stringify(next));
  } catch {
    // quota fallback — store metadata only
    try {
      const lite: OfflinePackRecord = { ...pack, lessons: undefined, questions: undefined };
      const liteMap = { ...current, [pack.id]: lite };
      localStorage.setItem(OFFLINE_PACKS_KEY, JSON.stringify(liteMap));
      return liteMap;
    } catch {
      return current;
    }
  }
  return next;
}

export function removeOfflinePack(packId: string): Record<string, OfflinePackRecord> {
  const current = getOfflinePacks();
  const next = { ...current };
  delete next[packId];
  try {
    localStorage.setItem(OFFLINE_PACKS_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}

export function getTotalOfflineSizeKb(packs: Record<string, OfflinePackRecord>): number {
  return Object.values(packs).reduce((sum, p) => sum + (p.sizeKb || 0), 0);
}

export function readDataSaver(): boolean {
  try {
    return localStorage.getItem(DATA_SAVER_KEY) === 'true';
  } catch {
    return false;
  }
}

export function writeDataSaver(enabled: boolean): void {
  try {
    localStorage.setItem(DATA_SAVER_KEY, enabled ? 'true' : 'false');
  } catch {
    // ignore
  }
}

export interface DailyPlanCheckState {
  dateKey: string;
  completedIds: string[];
  bonusXpClaimed: number;
}

export function getTodayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

export function readDailyChecklist(): DailyPlanCheckState {
  const today = getTodayKey();
  try {
    const raw = localStorage.getItem(DAILY_CHECKLIST_KEY);
    if (!raw) return { dateKey: today, completedIds: [], bonusXpClaimed: 0 };
    const parsed = JSON.parse(raw) as DailyPlanCheckState;
    if (parsed.dateKey !== today) {
      return { dateKey: today, completedIds: [], bonusXpClaimed: 0 };
    }
    return parsed;
  } catch {
    return { dateKey: today, completedIds: [], bonusXpClaimed: 0 };
  }
}

export function writeDailyChecklist(state: DailyPlanCheckState): void {
  try {
    localStorage.setItem(DAILY_CHECKLIST_KEY, JSON.stringify(state));
  } catch {
    // ignore
  }
}

export function getInstantTrilingualExplanation(
  params: {
    prompt: string;
    correctAnswer: string;
    selectedAnswer?: string | null;
    baseExplanation: string;
    whyWrong?: string;
    topic?: string;
  },
  lang: Language,
): { whyRight: string; whyWrongText: string; tip: string } {
  const { correctAnswer, selectedAnswer, baseExplanation, whyWrong, topic } = params;

  if (lang === 'om') {
    return {
      whyRight: `Deebiin sirriin "${correctAnswer}" dha. ${baseExplanation}`,
      whyWrongText: selectedAnswer
        ? selectedAnswer.toLowerCase() === correctAnswer.toLowerCase()
          ? `Filannoon kee "${selectedAnswer}" sirriidha! Hubannoon kee ${topic || 'mata-duree kana'} irratti gaariidha.`
          : whyWrong ||
            `Filannoon kee "${selectedAnswer}" hin sirranne sababni isaas ulaagaa gaaffii fi foormulaa sirrii "${correctAnswer}" fidu waliin hin walsimne.`
        : `Dogoggora hambisuuf dursa gaafficha suuta dubbisi, sana booda filannoowwan "${correctAnswer}" hin taane tokko tokkoon haqi.`,
      tip: `Gorsa: ${topic || 'Mata-duree kana'} irra deebi'uun gaaffilee 3 walfakkaatan shaakali.`,
    };
  }

  if (lang === 'am') {
    return {
      whyRight: `ትክክለኛው መልስ "${correctAnswer}" ነው። ${baseExplanation}`,
      whyWrongText: selectedAnswer
        ? selectedAnswer.toLowerCase() === correctAnswer.toLowerCase()
          ? `የመረጥከው መልስ "${selectedAnswer}" ትክክል ነው! በ${topic || 'ዚህ ርዕስ'} ላይ ጥሩ ግንዛቤ አለህ።`
          : whyWrong ||
            `የመረጥከው "${selectedAnswer}" ስህተት የሆነው ትክክለኛውን ቀመር ወይም ጽንሰ-ሀሳብ ተከትሎ ወደ "${correctAnswer}" ስለማያደርስ ነው።`
        : `ስህተትን ለማስቀረት መጀመሪያ የጥያቄውን ዋና ቃላት ለይተህ "${correctAnswer}" ያልሆኑትን አማራጮች አስወግድ።`,
      tip: `ምክር: በ${topic || 'ዚህ ርዕስ'} ላይ 3 ተመሳሳይ ጥያቄዎችን በመለማመድ እውቀትህን አጠናክር።`,
    };
  }

  return {
    whyRight: `The correct answer is "${correctAnswer}". ${baseExplanation}`,
    whyWrongText: selectedAnswer
      ? selectedAnswer.toLowerCase() === correctAnswer.toLowerCase()
        ? `Your choice "${selectedAnswer}" is correct! You clearly applied the key rule for ${topic || 'this concept'}.`
        : whyWrong ||
          `Your choice "${selectedAnswer}" is incorrect because it misses a step or applies the wrong rule compared to "${correctAnswer}".`
      : `Eliminate distractors that contradict the definition or formula before confirming "${correctAnswer}".`,
    tip: `Study tip: Try a 10-minute micro-quiz on ${topic || 'this topic'} to lock it in.`,
  };
}
