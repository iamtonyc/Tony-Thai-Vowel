import React from 'react';

const THAI_COMBINING_MARKS = /[\u0E31\u0E33-\u0E3A\u0E47-\u0E4E]/;

function splitThaiClusters(text: string): string[] {
  const clusters: string[] = [];
  for (const ch of text) {
    if (THAI_COMBINING_MARKS.test(ch) && clusters.length > 0) {
      clusters[clusters.length - 1] += ch;
    } else {
      clusters.push(ch);
    }
  }
  return clusters;
}

interface ColoredThaiVowelProps {
  vowel: string;
  className?: string;
  baseColorClass?: string;
  vowelColorClass?: string;
}

export function ColoredThaiVowel({
  vowel,
  className = '',
  baseColorClass = 'text-slate-900',
  vowelColorClass = 'text-red-600',
}: ColoredThaiVowelProps) {
  const clusters = splitThaiClusters(vowel);
  let seenFirstO = false;

  return (
    <span className={className} aria-label={vowel}>
      {clusters.map((cluster, idx) => {
        if (!seenFirstO && cluster.startsWith('อ')) {
          seenFirstO = true;
          if (cluster.length === 1) {
            return (
              <span key={idx} className={baseColorClass}>
                {cluster}
              </span>
            );
          }
          // Cluster has 'อ' plus Thai combining vowel mark(s) (e.g. อิ, อี, อุ, อู, อึ, อื, อั, อำ).
          // Keep the full cluster in one text node for proper Thai mark shaping, and overlay 'อ' in base color.
          return (
            <span key={idx} className="relative inline-block">
              <span className={vowelColorClass}>{cluster}</span>
              <span
                aria-hidden="true"
                className={`absolute left-0 top-0 pointer-events-none select-none ${baseColorClass}`}
              >
                อ
              </span>
            </span>
          );
        }

        return (
          <span key={idx} className={vowelColorClass}>
            {cluster}
          </span>
        );
      })}
    </span>
  );
}
