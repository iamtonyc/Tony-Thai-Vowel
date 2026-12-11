import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, WifiOff } from 'lucide-react';
import { ColoredThaiVowel } from './components/ColoredThaiVowel';
import { PWAInstallButton } from './components/PWAInstallButton';
import { useOnlineStatus } from './hooks/usePWAInstall';
import { parseVowelCsv, VowelCategory, VowelEntry } from './types/vowel';

const CSV_PATH = '/assets/aistudio/Thai-Vowel-App-2_7f236818.csv';

type FilterOption = 'All' | VowelCategory;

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
  const [filter, setFilter] = useState<FilterOption>('All');
  const [ttsStatus, setTtsStatus] = useState<'idle' | 'loading' | 'playing'>('idle');
  const [ttsError, setTtsError] = useState<string | null>(null);
  const isOnline = useOnlineStatus();

  const audioRef = useRef<HTMLAudioElement | null>(null);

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
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
    };
  }, []);

  const filteredVowels = useMemo(() => {
    if (filter === 'All') return vowels;
    return vowels.filter((v) => v.category === filter);
  }, [vowels, filter]);

  const counts = useMemo(() => {
    return {
      All: vowels.length,
      Short: vowels.filter((v) => v.category === 'Short').length,
      Long: vowels.filter((v) => v.category === 'Long').length,
      Special: vowels.filter((v) => v.category === 'Special').length,
    };
  }, [vowels]);

  const selectedIndex = useMemo(() => {
    if (!selectedVowel) return -1;
    return filteredVowels.findIndex((v) => v.id === selectedVowel.id);
  }, [filteredVowels, selectedVowel]);

  function stopCurrentAudio() {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      audioRef.current = null;
    }
    setTtsStatus('idle');
  }

  function handleSelectVowel(entry: VowelEntry) {
    stopCurrentAudio();
    setTtsError(null);
    setSelectedVowel(entry);
  }

  async function handleListen(entry: VowelEntry) {
    stopCurrentAudio();
    setTtsError(null);
    setTtsStatus('loading');

    try {
      const response = await fetch('/api/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ vowel: entry.vowel }),
      });

      const data = (await response.json()) as {
        audioBase64?: string;
        mimeType?: string;
        error?: string;
      };

      if (!response.ok || !data.audioBase64) {
        throw new Error(data.error || 'Unable to generate speech audio.');
      }

      const audio = new Audio(
        `data:${data.mimeType || 'audio/wav'};base64,${data.audioBase64}`
      );
      audioRef.current = audio;

      audio.onplay = () => setTtsStatus('playing');
      audio.onended = () => setTtsStatus('idle');
      audio.onerror = () => {
        setTtsStatus('idle');
        setTtsError('Unable to play the generated audio.');
      };

      await audio.play();
    } catch (err) {
      setTtsStatus('idle');
      setTtsError(
        err instanceof Error ? err.message : 'Google TTS request failed.'
      );
    }
  }

  function handleStep(delta: number) {
    if (filteredVowels.length === 0) return;
    if (selectedIndex === -1) {
      handleSelectVowel(filteredVowels[0]);
      return;
    }
    const nextIdx =
      (selectedIndex + delta + filteredVowels.length) % filteredVowels.length;
    handleSelectVowel(filteredVowels[nextIdx]);
  }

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
        <div className="max-w-6xl mx-auto px-4 sm:px-8 py-5 sm:py-7">
          {/* Toolbar row */}
          <div className="flex flex-wrap items-center justify-between gap-4 mb-5">
            <div className="flex items-center gap-2 text-sm text-slate-600">
              <span className="font-semibold text-slate-900">Vowel Map</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">
                {filteredVowels.length} of {vowels.length} vowels
              </span>
            </div>

            <div
              className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg"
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
                      className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors duration-150 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 ${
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
            <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-3.5 pb-4">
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
                    className={`flex items-center justify-center min-h-[96px] px-3 py-4 rounded-xl border transition-all duration-150 ease-out cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 focus-visible:ring-offset-2 active:scale-[0.98] ${getButtonColors(
                      item.category,
                      isSelected
                    )}`}
                  >
                    <ColoredThaiVowel
                      vowel={item.vowel}
                      className="font-thai text-4xl sm:text-5xl font-medium leading-[1.4] select-none"
                    />
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </main>

      {/* Lower Part: Selected Vowel Details */}
      <section
        aria-label="Vowel details"
        aria-live="polite"
        className="shrink-0 bg-white border-t border-slate-200 max-h-[42vh] overflow-y-auto"
      >
        <div className="max-w-6xl mx-auto px-4 sm:px-8 py-4 sm:py-6">
          {!selectedVowel ? (
            <div className="py-3 sm:py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Vowel Details
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  Click any vowel button above to inspect its Length/Form,
                  Reading Sound, and Pronunciation.
                </p>
              </div>
              <div className="text-xs text-slate-400 tabular-nums shrink-0">
                {vowels.length} entries loaded
              </div>
            </div>
          ) : (
            <div>
              <div className="grid grid-cols-2 md:grid-cols-12 gap-4 md:gap-0 items-center md:divide-x md:divide-slate-200">
                {/* Selected Vowel Glyph & Controls */}
                <div className="col-span-2 md:col-span-4 md:pr-6 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3.5">
                    <div
                      className={`w-14 h-14 sm:w-18 sm:h-18 rounded-xl border flex items-center justify-center shrink-0 ${getSwatchColor(
                        selectedVowel.category
                      )}`}
                    >
                      <ColoredThaiVowel
                        vowel={selectedVowel.vowel}
                        className="font-thai text-3xl sm:text-5xl font-medium leading-[1.4]"
                      />
                    </div>
                    <div>
                      <div className="text-xs font-medium text-slate-500">
                        Selected Vowel
                      </div>
                      <div className="flex items-baseline gap-3 mt-0.5">
                        <ColoredThaiVowel
                          vowel={selectedVowel.vowel}
                          className="font-thai text-xl sm:text-2xl font-semibold leading-[1.4]"
                        />
                        <a
                          href="#listen"
                          onClick={(e) => {
                            e.preventDefault();
                            if (ttsStatus !== 'loading') {
                              handleListen(selectedVowel);
                            }
                          }}
                          aria-disabled={ttsStatus === 'loading'}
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
                        </a>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleStep(-1)}
                      aria-label="Previous vowel"
                      title="Previous vowel"
                      className="p-2 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleStep(1)}
                      aria-label="Next vowel"
                      title="Next vowel"
                      className="p-2 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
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

                {/* Reading Sound */}
                <div className="col-span-1 md:col-span-2 md:px-6">
                  <div className="text-xs font-medium text-slate-500">
                    Reading Sound
                  </div>
                  <div className="mt-1 font-mono-code text-lg sm:text-2xl font-semibold text-slate-900">
                    {selectedVowel.readingSound}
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
          )}
        </div>
      </section>
    </div>
  );
}
