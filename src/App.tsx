import { useEffect, useMemo, useRef, useState } from 'react';
import { WifiOff } from 'lucide-react';
import { ColoredThaiVowel } from './components/ColoredThaiVowel';
import { PWAInstallButton } from './components/PWAInstallButton';
import { useOnlineStatus } from './hooks/usePWAInstall';
import { parseVowelCsv, VowelCategory, VowelEntry } from './types/vowel';

const CSV_PATH = '/assets/aistudio/Thai-Vowel-App-2_81ac995d.csv';

type TabOption = 'maps' | 'random';
type FilterOption = 'All' | VowelCategory;
type DifficultyOption = 'Easy' | 'Hard' | 'Both';

function getButtonColors(category: VowelCategory, isSelected: boolean): string {
  if (category === 'Short') {
    return isSelected
      ? 'bg-[#FECACA] border-[#DC2626] text-[#7F1D1D] ring-2 ring-slate-900 ring-offset-2 shadow-sm'
      : 'bg-[#FEE2E2] hover:bg-[#FECACA] border-[#FCA5A5] text-[#7F1D1D]';
  }
  if (category === 'Long') {
    return isSelected
      ? 'bg-[#BBF7D0] border-[#16A34A] text-[#14532D] ring-2 ring-slate-900 ring-offset-2 shadow-sm'
      : 'bg-[#DCFCE7] hover:bg-[#BBF7D0] border-[#86EFAC] text-[#14532D]';
  }
  return isSelected
    ? 'bg-[#FDE68A] border-[#D97706] text-[#78350F] ring-2 ring-slate-900 ring-offset-2 shadow-sm'
    : 'bg-[#FEF3C7] hover:bg-[#FDE68A] border-[#FCD34D] text-[#78350F]';
}

function getSwatchColor(category: VowelCategory): string {
  if (category === 'Short') return 'bg-[#FEE2E2] border-[#FCA5A5]';
  if (category === 'Long') return 'bg-[#DCFCE7] border-[#86EFAC]';
  return 'bg-[#FEF3C7] border-[#FCD34D]';
}

export default function App() {
  const [vowels, setVowels] = useState<VowelEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedVowel, setSelectedVowel] = useState<VowelEntry | null>(null);
  const [activeTab, setActiveTab] = useState<TabOption>('random');
  const [difficulty, setDifficulty] = useState<DifficultyOption>('Both');
  const [filter, setFilter] = useState<FilterOption>('All');
  const [randomVowel, setRandomVowel] = useState<VowelEntry | null>(null);
  const [ttsStatus, setTtsStatus] = useState<'idle' | 'loading' | 'playing'>('idle');
  const [ttsError, setTtsError] = useState<string | null>(null);
  const isOnline = useOnlineStatus();

  const audioCtxRef = useRef<AudioContext | null>(null);
  const activeSourceRef = useRef<AudioBufferSourceNode | null>(null);
  const audioCacheRef = useRef<Map<string, ArrayBuffer>>(new Map());

  useEffect(() => {
    let active = true;

    async function loadCsv() {
      try {
        setLoading(true);
        setError(null);
        const res = await fetch(CSV_PATH);
        if (!res.ok) {
          throw new Error(`Unable to load vowel dataset (${res.status})`);
        }
        const text = await res.text();
        const parsed = parseVowelCsv(text);
        if (!active) return;
        setVowels(parsed);
      } catch (err) {
        if (!active) return;
        setError(
          err instanceof Error ? err.message : 'Failed to load vowel data.'
        );
      } finally {
        if (active) setLoading(false);
      }
    }

    loadCsv();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    return () => {
      if (activeSourceRef.current) {
        try {
          activeSourceRef.current.stop();
        } catch {
          // ignore already stopped
        }
        activeSourceRef.current = null;
      }
      if (audioCtxRef.current) {
        void audioCtxRef.current.close();
        audioCtxRef.current = null;
      }
    };
  }, []);

  const difficultyVowels = useMemo(() => {
    if (difficulty === 'Both') return vowels;
    const target = difficulty.toLowerCase();
    return vowels.filter((v) => v.difficulty.trim().toLowerCase() === target);
  }, [vowels, difficulty]);

  const difficultyCounts = useMemo(() => {
    return {
      Easy: vowels.filter((v) => v.difficulty.trim().toLowerCase() === 'easy')
        .length,
      Hard: vowels.filter((v) => v.difficulty.trim().toLowerCase() === 'hard')
        .length,
      Both: vowels.length,
    };
  }, [vowels]);

  const filteredVowels = useMemo(() => {
    if (filter === 'All') return difficultyVowels;
    return difficultyVowels.filter((v) => v.category === filter);
  }, [difficultyVowels, filter]);

  const counts = useMemo(() => {
    return {
      All: difficultyVowels.length,
      Short: difficultyVowels.filter((v) => v.category === 'Short').length,
      Long: difficultyVowels.filter((v) => v.category === 'Long').length,
      Special: difficultyVowels.filter((v) => v.category === 'Special').length,
    };
  }, [difficultyVowels]);

  function stopCurrentAudio() {
    if (activeSourceRef.current) {
      try {
        activeSourceRef.current.onended = null;
        activeSourceRef.current.stop();
      } catch {
        // ignore if already stopped
      }
      activeSourceRef.current = null;
    }
    setTtsStatus('idle');
  }

  function handleSelectVowel(entry: VowelEntry) {
    stopCurrentAudio();
    setTtsError(null);
    setSelectedVowel(entry);
  }

  function handleDifficultyChange(next: DifficultyOption) {
    setDifficulty(next);
    if (next !== 'Both') {
      const target = next.toLowerCase();
      if (
        randomVowel &&
        randomVowel.difficulty.trim().toLowerCase() !== target
      ) {
        setRandomVowel(null);
      }
      if (
        selectedVowel &&
        selectedVowel.difficulty.trim().toLowerCase() !== target
      ) {
        stopCurrentAudio();
        setTtsError(null);
        setSelectedVowel(null);
      }
    }
  }

  function handleShowRandomVowel() {
    if (difficultyVowels.length === 0) return;
    stopCurrentAudio();
    setTtsError(null);
    setSelectedVowel(null);
    let candidates = difficultyVowels;
    if (difficultyVowels.length > 1 && randomVowel) {
      candidates = difficultyVowels.filter((v) => v.id !== randomVowel.id);
    }
    const next = candidates[Math.floor(Math.random() * candidates.length)];
    setRandomVowel(next);
  }

  function base64ToArrayBuffer(base64: string): ArrayBuffer {
    const binary = window.atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes.buffer;
  }

  async function playWavBuffer(ctx: AudioContext, rawBuffer: ArrayBuffer) {
    const decoded = await ctx.decodeAudioData(rawBuffer.slice(0));
    stopCurrentAudio();
    const source = ctx.createBufferSource();
    source.buffer = decoded;
    source.connect(ctx.destination);
    activeSourceRef.current = source;
    setTtsStatus('playing');
    source.onended = () => {
      if (activeSourceRef.current === source) {
        activeSourceRef.current = null;
        setTtsStatus('idle');
      }
    };
    source.start(0);
  }

  async function handleListen(entry: VowelEntry) {
    stopCurrentAudio();
    setTtsError(null);

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;

    if (!AudioCtx) {
      setTtsError('Audio playback is not supported in this browser.');
      return;
    }

    if (!audioCtxRef.current || audioCtxRef.current.state === 'closed') {
      audioCtxRef.current = new AudioCtx();
    }
    const ctx = audioCtxRef.current;

    // Resume synchronously inside click handler so async fetch playback is permitted on mobile/desktop.
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }

    const cachedBuffer = audioCacheRef.current.get(entry.vowel);
    if (cachedBuffer) {
      try {
        await playWavBuffer(ctx, cachedBuffer);
      } catch {
        setTtsStatus('idle');
        setTtsError('Unable to play cached audio.');
      }
      return;
    }

    setTtsStatus('loading');

    try {
      const response = await fetch('/api/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ vowel: entry.vowel }),
      });

      const contentType = response.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        throw new Error(
          `TTS service returned unexpected response (${response.status}).`
        );
      }

      const data = (await response.json()) as {
        audioBase64?: string;
        mimeType?: string;
        error?: string;
      };

      if (!response.ok || !data.audioBase64) {
        throw new Error(data.error || 'Unable to generate speech audio.');
      }

      const wavBuffer = base64ToArrayBuffer(data.audioBase64);
      audioCacheRef.current.set(entry.vowel, wavBuffer);

      if (ctx.state === 'suspended') {
        await ctx.resume();
      }

      await playWavBuffer(ctx, wavBuffer);
    } catch (err) {
      setTtsStatus('idle');
      setTtsError(
        err instanceof Error ? err.message : 'Google TTS request failed.'
      );
    }
  }

  const vowelDetailsContent = !selectedVowel ? (
    <div className="py-3 sm:py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
      <div>
        <h2 className="text-base font-semibold text-slate-900">
          Vowel Details
        </h2>
        <p className="mt-1 text-sm text-slate-500">
          {activeTab === 'random'
            ? randomVowel
              ? 'Click the vowel button above to inspect its Reading Sound, Length/Form, and Pronunciation.'
              : 'Click "Show Vowel" above, then click the vowel button to inspect its details.'
            : 'Click any vowel button above to inspect its Reading Sound, Length/Form, and Pronunciation.'}
        </p>
      </div>
      <div className="text-xs text-slate-400 tabular-nums shrink-0">
        {vowels.length} entries loaded
      </div>
    </div>
  ) : (
    <div>
      <div className="grid grid-cols-2 md:grid-cols-12 gap-4 md:gap-0 items-center md:divide-x md:divide-slate-200">
        {/* Selected Vowel Glyph & Listen Link */}
        <div className="col-span-2 md:col-span-3 md:pr-6">
          <div className="text-xs font-medium text-slate-500">
            Selected Vowel
          </div>
          <div className="flex items-baseline gap-4 mt-1">
            <ColoredThaiVowel
              vowel={selectedVowel.vowel}
              className="font-thai text-3xl sm:text-4xl font-semibold leading-[1.3]"
            />
            <button
              type="button"
              onClick={() => {
                if (ttsStatus !== 'loading') {
                  void handleListen(selectedVowel);
                }
              }}
              disabled={ttsStatus === 'loading'}
              className={`text-sm font-medium underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 rounded ${
                ttsStatus === 'loading'
                  ? 'text-slate-400 decoration-slate-300 cursor-wait'
                  : 'text-slate-900 decoration-slate-400 hover:decoration-slate-900 cursor-pointer'
              }`}
            >
              {ttsStatus === 'loading'
                ? 'Loading...'
                : ttsStatus === 'playing'
                ? 'Playing...'
                : 'Listen'}
            </button>
          </div>
        </div>

        {/* Reading Sound */}
        <div className="col-span-1 md:col-span-3 md:px-6">
          <div className="text-xs font-medium text-slate-500">
            Reading Sound
          </div>
          <div className="mt-1 font-mono-code text-lg sm:text-2xl font-semibold text-red-600">
            {selectedVowel.readingSound}
          </div>
        </div>

        {/* Length / Form */}
        <div className="col-span-1 md:col-span-3 md:px-6">
          <div className="text-xs font-medium text-slate-500">
            Length/Form
          </div>
          <div className="mt-1 flex items-center gap-2">
            <span
              className={`w-3.5 h-3.5 rounded border shrink-0 ${getSwatchColor(
                selectedVowel.category
              )}`}
              aria-hidden="true"
            />
            <span className="text-base sm:text-xl font-semibold text-slate-900">
              {selectedVowel.lengthForm}
            </span>
          </div>
        </div>

        {/* Pronunciation */}
        <div className="col-span-2 md:col-span-3 md:pl-6">
          <div className="text-xs font-medium text-slate-500">
            Pronunciation
          </div>
          <div className="mt-1 text-base sm:text-xl font-semibold text-slate-900">
            {selectedVowel.pronunciation}
          </div>
        </div>
      </div>

      {ttsError && (
        <p className="mt-3 text-xs font-medium text-red-700">
          {ttsError}
        </p>
      )}
    </div>
  );

  const difficultyFilterControl = (
    <div
      className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg"
      role="group"
      aria-label="Filter vowels by difficulty"
    >
      {(['Easy', 'Hard', 'Both'] as DifficultyOption[]).map((option) => {
        const isActive = difficulty === option;
        return (
          <button
            key={option}
            type="button"
            aria-pressed={isActive}
            onClick={() => handleDifficultyChange(option)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 ${
              isActive
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {option} ({difficultyCounts[option]})
          </button>
        );
      })}
    </div>
  );

  return (
    <div className="h-screen flex flex-col bg-slate-50 text-slate-900 overflow-hidden">
      {/* Top Header */}
      <header className="shrink-0 bg-white border-b border-slate-200">
        <div className="max-w-6xl mx-auto px-4 sm:px-8 h-14 sm:h-16 flex items-center justify-between gap-4">
          <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
            Thai Vowel
          </h1>

          <div className="flex items-center gap-5 shrink-0">
            <div className="hidden sm:flex items-center gap-5 text-xs text-slate-600 whitespace-nowrap shrink-0">
              <span className="inline-flex items-center gap-2">
                <span
                  className="w-3.5 h-3.5 rounded border bg-[#FEE2E2] border-[#FCA5A5] inline-block"
                  aria-hidden="true"
                />
                Short
              </span>
              <span className="inline-flex items-center gap-2">
                <span
                  className="w-3.5 h-3.5 rounded border bg-[#DCFCE7] border-[#86EFAC] inline-block"
                  aria-hidden="true"
                />
                Long
              </span>
              <span className="inline-flex items-center gap-2">
                <span
                  className="w-3.5 h-3.5 rounded border bg-[#FEF3C7] border-[#FCD34D] inline-block"
                  aria-hidden="true"
                />
                Special
              </span>
            </div>
            <PWAInstallButton />
          </div>
        </div>
        {!isOnline && (
          <div className="bg-amber-50 border-t border-amber-200 px-4 sm:px-8 py-1.5">
            <div className="max-w-6xl mx-auto flex items-center gap-2 text-xs font-medium text-amber-900">
              <WifiOff className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Offline mode — vowel map works from cached data; audio requires a connection.</span>
            </div>
          </div>
        )}
      </header>

      {/* Upper Part: Vertical Scrollable Vowel Map (Left to Right, Top to Down) */}
      <main
        className="flex-1 min-h-0 overflow-y-auto"
        aria-label="Thai Vowel Map"
      >
        <div className="max-w-6xl mx-auto px-4 sm:px-8 py-4 sm:py-6">
          {/* Primary Tabs: Random / Vowel Maps */}
          <div
            className="flex items-center gap-6 border-b border-slate-200 mb-5"
            role="tablist"
            aria-label="App views"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'random'}
              onClick={() => {
                if (activeTab !== 'random') {
                  stopCurrentAudio();
                  setTtsError(null);
                  setSelectedVowel(null);
                }
                setActiveTab('random');
              }}
              className={`pb-2.5 -mb-px text-sm font-semibold border-b-2 transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 rounded-t ${
                activeTab === 'random'
                  ? 'border-slate-900 text-slate-900'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              Random
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'maps'}
              onClick={() => setActiveTab('maps')}
              className={`pb-2.5 -mb-px text-sm font-semibold border-b-2 transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 rounded-t ${
                activeTab === 'maps'
                  ? 'border-slate-900 text-slate-900'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              Vowel Maps
            </button>
          </div>

          {activeTab === 'maps' ? (
            <>
              {/* Filter Toolbar inside Vowel Maps tab */}
              <div className="flex flex-wrap items-start justify-between gap-4 mb-5">
                <div className="flex items-center gap-2 text-sm text-slate-600 pt-1.5">
                  <span className="tabular-nums">
                    {filteredVowels.length} of {difficultyVowels.length} vowels
                  </span>
                </div>

                <div className="flex flex-col items-end gap-2">
                  <div
                    className="flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-lg"
                    role="group"
                    aria-label="Filter vowels by length or form"
                  >
                    {(['All', 'Short', 'Long', 'Special'] as FilterOption[]).map(
                      (option) => {
                        const isActive = filter === option;
                        return (
                          <button
                            key={option}
                            type="button"
                            onClick={() => setFilter(option)}
                            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 ${
                              isActive
                                ? 'bg-white text-slate-900 shadow-xs'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            {option} ({counts[option]})
                          </button>
                        );
                      }
                    )}
                  </div>

                  {difficultyFilterControl}
                </div>
              </div>

              {/* Mobile compact legend */}
              <div className="flex sm:hidden items-center gap-4 text-xs text-slate-600 mb-4">
                <span className="inline-flex items-center gap-1.5">
                  <span
                    className="w-3 h-3 rounded border bg-[#FEE2E2] border-[#FCA5A5] inline-block"
                    aria-hidden="true"
                  />
                  Short
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span
                    className="w-3 h-3 rounded border bg-[#DCFCE7] border-[#86EFAC] inline-block"
                    aria-hidden="true"
                  />
                  Long
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span
                    className="w-3 h-3 rounded border bg-[#FEF3C7] border-[#FCD34D] inline-block"
                    aria-hidden="true"
                  />
                  Special
                </span>
              </div>

              {/* Loading / Error / Grid */}
              {loading ? (
                <div className="py-16 text-center text-sm text-slate-500">
                  Loading vowel map...
                </div>
              ) : error ? (
                <div className="py-12 px-6 bg-white border border-red-200 rounded-xl text-center">
                  <p className="text-sm font-medium text-red-700">{error}</p>
                </div>
              ) : filteredVowels.length === 0 ? (
                <div className="py-16 text-center text-sm text-slate-500">
                  No vowels match the selected filter.
                </div>
              ) : (
                <div className="grid grid-cols-4 sm:grid-cols-6 md:grid-cols-8 gap-2.5 pb-4">
                  {filteredVowels.map((item) => {
                    const isSelected = selectedVowel?.id === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleSelectVowel(item)}
                        aria-pressed={isSelected}
                        aria-label={`${item.vowel} (${item.lengthForm})`}
                        title={`${item.vowel} — ${item.lengthForm}`}
                        className={`flex items-center justify-center min-h-[56px] sm:min-h-[64px] px-2 py-2 rounded-lg border transition-all duration-150 ease-out cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 focus-visible:ring-offset-2 active:scale-[0.98] ${getButtonColors(
                          item.category,
                          isSelected
                        )}`}
                      >
                        <ColoredThaiVowel
                          vowel={item.vowel}
                          className="font-thai text-2xl sm:text-3xl font-medium leading-[1.3] select-none"
                        />
                      </button>
                    );
                  })}
                </div>
              )}
            </>
          ) : loading ? (
            <div className="py-16 text-center text-sm text-slate-500">
              Loading vowels...
            </div>
          ) : error ? (
            <div className="py-12 px-6 bg-white border border-red-200 rounded-xl text-center">
              <p className="text-sm font-medium text-red-700">{error}</p>
            </div>
          ) : (
            <div className="py-1 flex flex-col items-start gap-5">
              {difficultyFilterControl}

              <button
                type="button"
                onClick={handleShowRandomVowel}
                disabled={difficultyVowels.length === 0}
                className="h-[120px] px-6 inline-flex items-center justify-center text-sm font-medium rounded-lg bg-slate-900 text-white hover:bg-slate-800 disabled:bg-slate-300 disabled:cursor-not-allowed transition-colors duration-150 cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 focus-visible:ring-offset-2 active:scale-[0.98]"
              >
                Show Vowel
              </button>

              {randomVowel ? (
                <button
                  type="button"
                  onClick={() => handleSelectVowel(randomVowel)}
                  aria-pressed={selectedVowel?.id === randomVowel.id}
                  aria-label={`${randomVowel.vowel} (${randomVowel.lengthForm})`}
                  title={`${randomVowel.vowel} — ${randomVowel.lengthForm}`}
                  className={`flex items-center justify-center min-h-[84px] min-w-[132px] px-6 py-4 rounded-xl border transition-all duration-150 ease-out cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 focus-visible:ring-offset-2 active:scale-[0.98] ${getButtonColors(
                    randomVowel.category,
                    selectedVowel?.id === randomVowel.id
                  )}`}
                >
                  <ColoredThaiVowel
                    vowel={randomVowel.vowel}
                    className="font-thai text-4xl sm:text-5xl font-medium leading-[1.3] select-none"
                  />
                </button>
              ) : (
                <p className="text-sm text-slate-500">
                  Click &ldquo;Show Vowel&rdquo; to display a random Thai vowel.
                </p>
              )}

              <section
                aria-label="Vowel details"
                aria-live="polite"
                className="w-full bg-white border border-slate-200 rounded-xl px-4 sm:px-6 py-4 sm:py-5"
              >
                {vowelDetailsContent}
              </section>
            </div>
          )}
        </div>
      </main>

      {/* Lower Part: Selected Vowel Details (Vowel Maps tab only) */}
      {activeTab === 'maps' && (
        <section
          aria-label="Vowel details"
          aria-live="polite"
          className="shrink-0 bg-white border-t border-slate-200 max-h-[42vh] overflow-y-auto"
        >
          <div className="max-w-6xl mx-auto px-4 sm:px-8 py-4 sm:py-6">
            {vowelDetailsContent}
          </div>
        </section>
      )}
    </div>
  );
}
