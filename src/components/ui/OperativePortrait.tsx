import React, { useState } from 'react';
import type { OperativeDefinition } from '../../game/engine';

interface OperativePortraitProps {
  operative: Pick<OperativeDefinition, 'portrait' | 'nameFa' | 'codename' | 'classifiedCrest' | 'accentHex'>;
  className?: string;
  locked?: boolean;
  imgClassName?: string;
}

/**
 * Smart portrait renderer:
 * - Shows crisp photorealistic image for operatives with generated portraits.
 * - Shows bespoke obsidian + electric-lime classified SVG dossier silhouettes
 *   for redacted elite operatives (`phantom` / `apex`) and as a zero-broken-image fallback.
 */
export const OperativePortrait: React.FC<OperativePortraitProps> = ({
  operative,
  className = 'h-full w-full',
  locked = false,
  imgClassName = 'object-cover object-top',
}) => {
  const [failed, setFailed] = useState(false);

  if (operative.classifiedCrest || failed || !operative.portrait) {
    const isApex = operative.classifiedCrest === 'apex';
    const accent = isApex ? '#FACC15' : operative.accentHex || '#C6F432';

    return (
      <div
        className={`relative flex items-center justify-center overflow-hidden bg-[#070A10] ${
          locked ? 'grayscale brightness-75' : ''
        } ${className}`}
        aria-label={operative.nameFa}
      >
        <div
          className="absolute inset-0"
          style={{
            background: `radial-gradient(circle at 50% 38%, ${accent}26, transparent 62%), linear-gradient(180deg, #0D1420 0%, #06090F 100%)`,
          }}
        />
        <svg viewBox="0 0 120 120" className="relative z-10 h-full w-full" aria-hidden="true">
          {/* Subtle tactical reticle rings */}
          <circle cx="60" cy="54" r="38" fill="none" stroke={accent} strokeOpacity="0.18" strokeDasharray="4 4" />
          <circle cx="60" cy="54" r="28" fill="none" stroke={accent} strokeOpacity="0.12" />
          {/* Shoulders & matte tactical armor silhouette */}
          <path
            d="M16 120 C18 92, 34 80, 60 80 C86 80, 102 92, 104 120 Z"
            fill="#111826"
            stroke={accent}
            strokeOpacity="0.4"
            strokeWidth="1.2"
          />
          <path d="M44 82 L60 98 L76 82" fill="none" stroke={accent} strokeOpacity="0.5" strokeWidth="1.5" />
          {/* Hood / tactical helm */}
          {isApex ? (
            <>
              <path
                d="M36 52 C36 30, 84 30, 84 52 L80 72 C74 82, 46 82, 40 72 Z"
                fill="#0D131F"
                stroke={accent}
                strokeWidth="1.4"
                strokeOpacity="0.7"
              />
              {/* Glowing Apex Visor */}
              <path d="M41 50 L60 54 L79 50 L76 58 L60 61 L44 58 Z" fill={accent} fillOpacity="0.9" />
              <line x1="60" y1="30" x2="60" y2="46" stroke={accent} strokeWidth="1.2" strokeOpacity="0.5" />
            </>
          ) : (
            <>
              <path
                d="M32 62 C32 28, 88 28, 88 62 L82 78 C72 86, 48 86, 38 78 Z"
                fill="#0B101A"
                stroke={accent}
                strokeWidth="1.3"
                strokeOpacity="0.65"
              />
              <path
                d="M44 53 C49 48, 71 48, 76 53 L73 59 C67 62, 53 62, 47 59 Z"
                fill="#05080D"
                stroke={accent}
                strokeWidth="1"
              />
              <circle cx="53" cy="55" r="2.2" fill={accent} />
              <circle cx="67" cy="55" r="2.2" fill={accent} />
            </>
          )}
        </svg>
      </div>
    );
  }

  return (
    <img
      src={operative.portrait}
      alt={operative.nameFa}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`${className} ${imgClassName} ${locked ? 'grayscale brightness-50' : ''}`}
    />
  );
};
