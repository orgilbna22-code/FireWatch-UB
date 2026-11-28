import React, { useId } from 'react';

interface Props {
  size?: number;
  /** Animated flame tongues + rising sparks (CSS transforms only; static under reduced motion). */
  animated?: boolean;
  /** Draw inside a soft-3D glass "app icon" tile. */
  tile?: boolean;
  className?: string;
  label?: string;
}

/**
 * FIREWATCH flame mark — three layered vector tongues with gradient fills.
 * Pure SVG + CSS keyframes on `transform`/`opacity` → composited on the GPU,
 * no canvas, no JS animation loop, crisp at any size.
 */
export const FlameMark: React.FC<Props> = ({ size = 96, animated = true, tile = true, className = '', label }) => {
  const id = useId().replace(/:/g, '');
  const flame = (
    <svg
      viewBox="0 0 100 124"
      width={tile ? size * 0.62 : size}
      height={(tile ? size * 0.62 : size) * 1.24}
      className={`fw-flame ${animated ? 'fw-flame--live' : ''}`}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      <defs>
        <linearGradient id={`o${id}`} x1="0" y1="1" x2="0" y2="0">
          <stop offset="0" stopColor="#b3122b" />
          <stop offset="0.45" stopColor="#f0441f" />
          <stop offset="1" stopColor="#ff9a3c" />
        </linearGradient>
        <linearGradient id={`m${id}`} x1="0" y1="1" x2="0" y2="0">
          <stop offset="0" stopColor="#ff5a1f" />
          <stop offset="0.6" stopColor="#ffa53a" />
          <stop offset="1" stopColor="#ffd36b" />
        </linearGradient>
        <linearGradient id={`c${id}`} x1="0" y1="1" x2="0" y2="0">
          <stop offset="0" stopColor="#ffe9a8" />
          <stop offset="1" stopColor="#fffaf0" />
        </linearGradient>
        <radialGradient id={`g${id}`} cx="0.5" cy="0.85" r="0.55">
          <stop offset="0" stopColor="#ff7a2a" stopOpacity="0.75" />
          <stop offset="1" stopColor="#ff7a2a" stopOpacity="0" />
        </radialGradient>
      </defs>
      <ellipse className="fw-flame-glow" cx="50" cy="104" rx="46" ry="26" fill={`url(#g${id})`} />
      <g className="fw-flame-outer">
        <path
          d="M50 6C62 30 86 44 84 76C83 100 67 116 50 116C32 116 16 101 16 78C16 58 28 48 34 34C37 46 42 52 48 54C44 40 42 22 50 6Z"
          fill={`url(#o${id})`}
        />
      </g>
      <g className="fw-flame-mid">
        <path
          d="M52 36C60 54 72 62 71 82C70 99 61 108 50 108C38 108 29 99 29 85C29 72 37 66 41 56C43 64 46 68 50 69C48 58 48 46 52 36Z"
          fill={`url(#m${id})`}
        />
      </g>
      <g className="fw-flame-core">
        <path
          d="M50 66C55 77 61 82 61 92C61 102 56 106 50 106C44 106 39 101 39 93C39 86 44 82 46 76C47 80 49 82 51 82C50 77 49 72 50 66Z"
          fill={`url(#c${id})`}
        />
      </g>
      {animated && (
        <g className="fw-flame-sparks" fill="#ffc46b">
          <circle cx="36" cy="40" r="2.2" />
          <circle cx="64" cy="30" r="1.8" />
          <circle cx="56" cy="16" r="1.5" />
        </g>
      )}
    </svg>
  );
  if (!tile) return <span className={className}>{flame}</span>;
  return (
    <span className={`fw-flame-tile ${className}`} style={{ width: size, height: size, borderRadius: size * 0.27 }}>
      {flame}
    </span>
  );
};
