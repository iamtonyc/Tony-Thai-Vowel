export type VowelCategory = 'Short' | 'Long' | 'Special';

export interface VowelEntry {
  id: number;
  vowel: string;
  lengthForm: string;
  category: VowelCategory;
  readingSound: string;
  pronunciation: string;
  difficulty: string;
}

export function classifyLengthForm(lengthForm: string): VowelCategory {
  const normalized = lengthForm.trim().toLowerCase();
  if (normalized === 'short') return 'Short';
  if (normalized === 'long') return 'Long';
  return 'Special';
}

function parseCsvLine(line: string): string[] {
  const fields: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      fields.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  fields.push(current.trim());
  return fields;
}

export function parseVowelCsv(csvText: string): VowelEntry[] {
  const cleaned = csvText.replace(/^\uFEFF/, '');
  const lines = cleaned
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);

  if (lines.length <= 1) {
    return [];
  }

  const headers = parseCsvLine(lines[0]).map((h) => h.toLowerCase());
  const vowelIdx = headers.findIndex((h) => h === 'vowel');
  const lengthIdx = headers.findIndex((h) => h.includes('length'));
  const soundIdx = headers.findIndex((h) => h.includes('reading'));
  const pronIdx = headers.findIndex((h) => h.includes('pronounc') || h.includes('pronunc'));
  const diffIdx = headers.findIndex((h) => h.includes('easy') || h.includes('hard') || h.includes('difficulty'));

  const resolvedVowelIdx = vowelIdx >= 0 ? vowelIdx : 0;
  const resolvedLengthIdx = lengthIdx >= 0 ? lengthIdx : 1;
  const resolvedSoundIdx = soundIdx >= 0 ? soundIdx : 2;
  const resolvedPronIdx = pronIdx >= 0 ? pronIdx : 3;
  const resolvedDiffIdx = diffIdx >= 0 ? diffIdx : 4;

  const entries: VowelEntry[] = [];

  for (let i = 1; i < lines.length; i++) {
    const cols = parseCsvLine(lines[i]);
    const vowel = cols[resolvedVowelIdx] ?? '';
    if (!vowel) continue;

    const lengthForm = cols[resolvedLengthIdx] ?? '';
    const readingSound = cols[resolvedSoundIdx] ?? '';
    const pronunciation = cols[resolvedPronIdx] ?? '';
    const difficulty = cols[resolvedDiffIdx] ?? '';

    entries.push({
      id: i,
      vowel,
      lengthForm,
      category: classifyLengthForm(lengthForm),
      readingSound,
      pronunciation,
      difficulty,
    });
  }

  return entries;
}
