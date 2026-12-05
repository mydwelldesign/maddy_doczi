import React from 'react';

interface DocziDancingMascotProps {
  mode?: 'processing' | 'celebrating' | 'paused';
  reducedMotion?: boolean;
  size?: 'md' | 'lg';
}

/**
 * Lightweight inline SVG + CSS dancing Doczi cartoon mascot.
 * Matches Doczi's white rounded document body, purple folded corner, big expressive eyes,
 * rosy cheeks, cheerful smile, Doczi badge, waving arms, purple sneakers, and orbiting Word/Excel tiles.
 */
export const DocziDancingMascot: React.FC<DocziDancingMascotProps> = ({
  mode = 'processing',
  reducedMotion = false,
  size = 'lg',
}) => {
  const animate = !reducedMotion && mode === 'processing';
  const celebrate = !reducedMotion && mode === 'celebrating';
  const dims = size === 'lg' ? 'w-44 h-44 sm:w-52 sm:h-52' : 'w-32 h-32';

  return (
    <div
      data-testid="doczi-dancing-mascot"
      data-mascot-mode={mode}
      className={`relative inline-flex items-center justify-center select-none ${dims}`}
      aria-hidden="true"
    >
      {/* Soft luminous magic aura behind Doczi */}
      <div className="absolute inset-4 rounded-full bg-gradient-to-tr from-[#7048F8]/20 via-[#397BFF]/15 to-[#28CFA1]/20 blur-xl pointer-events-none" />

      <svg
        viewBox="0 0 200 200"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="relative z-10 w-full h-full overflow-visible"
      >
        <defs>
          <linearGradient id="docziFoldGrad" x1="118" y1="36" x2="146" y2="64" gradientUnits="userSpaceOnUse">
            <stop stopColor="#8E6CFF" />
            <stop offset="1" stopColor="#5D35E8" />
          </linearGradient>
          <linearGradient id="docziSneakerGrad" x1="0" y1="0" x2="1" y2="1">
            <stop stopColor="#7048F8" />
            <stop offset="1" stopColor="#4F29D6" />
          </linearGradient>
          <filter id="docziCardShadow" x="34" y="28" width="132" height="146" filterUnits="userSpaceOnUse">
            <feDropShadow dx="0" dy="8" stdDeviation="7" floodColor="#1D1645" floodOpacity="0.16" />
          </filter>
        </defs>

        {/* Ground Shadow Ellipse */}
        <ellipse
          cx="100"
          cy="176"
          rx="42"
          ry="8"
          fill="#1D1645"
          fillOpacity="0.12"
        />

        {/* Orbiting Sparkles */}
        <g className={animate ? 'doczi-anim-sparkle' : undefined}>
          <path
            d="M36 42L39 49L46 52L39 55L36 62L33 55L26 52L33 49L36 42Z"
            fill="#FFCA55"
          />
        </g>
        <g
          className={animate ? 'doczi-anim-sparkle' : undefined}
          style={animate ? { animationDelay: '0.45s' } : undefined}
        >
          <path
            d="M166 44L168.5 50L174.5 52.5L168.5 55L166 61L163.5 55L157.5 52.5L163.5 50L166 44Z"
            fill="#28CFA1"
          />
        </g>
        <g
          className={animate ? 'doczi-anim-sparkle' : undefined}
          style={animate ? { animationDelay: '0.85s' } : undefined}
        >
          <path
            d="M168 134L170 139L175 141L170 143L168 148L166 143L161 141L166 139L168 134Z"
            fill="#7048F8"
          />
        </g>

        {/* Orbiting Floating Word Icon */}
        <g className={animate ? 'doczi-anim-orbit-a' : undefined}>
          <rect
            x="14"
            y="84"
            width="28"
            height="32"
            rx="8"
            fill="#397BFF"
            stroke="#FFFFFF"
            strokeWidth="2.5"
          />
          <text
            x="28"
            y="105"
            textAnchor="middle"
            fill="#FFFFFF"
            fontSize="14"
            fontWeight="800"
            fontFamily="Plus Jakarta Sans, sans-serif"
          >
            W
          </text>
        </g>

        {/* Orbiting Floating Excel Icon */}
        <g className={animate ? 'doczi-anim-orbit-b' : undefined}>
          <rect
            x="158"
            y="78"
            width="28"
            height="32"
            rx="8"
            fill="#28CFA1"
            stroke="#FFFFFF"
            strokeWidth="2.5"
          />
          <text
            x="172"
            y="99"
            textAnchor="middle"
            fill="#0D3B2E"
            fontSize="14"
            fontWeight="800"
            fontFamily="Plus Jakarta Sans, sans-serif"
          >
            X
          </text>
        </g>

        {/* Magic Swirl Arc */}
        <path
          d="M42 132C58 158 142 158 158 128"
          stroke="#7048F8"
          strokeOpacity="0.28"
          strokeWidth="3"
          strokeLinecap="round"
          strokeDasharray="6 6"
        />

        {/* Main Dancing Character Group */}
        <g
          className={
            celebrate
              ? 'doczi-anim-celebrate'
              : animate
                ? 'doczi-anim-body'
                : undefined
          }
        >
          {/* Left Purple Sneaker & Leg */}
          <g className={animate ? 'doczi-anim-foot-left' : undefined}>
            <path
              d="M84 146V162"
              stroke="#5D35E8"
              strokeWidth="7"
              strokeLinecap="round"
            />
            <rect
              x="66"
              y="158"
              width="25"
              height="13"
              rx="6.5"
              fill="url(#docziSneakerGrad)"
            />
            <path
              d="M68 168H89"
              stroke="#FFFFFF"
              strokeWidth="2.5"
              strokeLinecap="round"
            />
          </g>

          {/* Right Purple Sneaker & Leg */}
          <g className={animate ? 'doczi-anim-foot-right' : undefined}>
            <path
              d="M116 146V162"
              stroke="#5D35E8"
              strokeWidth="7"
              strokeLinecap="round"
            />
            <rect
              x="109"
              y="158"
              width="25"
              height="13"
              rx="6.5"
              fill="url(#docziSneakerGrad)"
            />
            <path
              d="M111 168H132"
              stroke="#FFFFFF"
              strokeWidth="2.5"
              strokeLinecap="round"
            />
          </g>

          {/* Left Waving Arm */}
          <g className={animate ? 'doczi-anim-arm-left' : undefined}>
            <path
              d="M57 104C44 98 40 84 46 74"
              stroke="#7048F8"
              strokeWidth="7.5"
              strokeLinecap="round"
            />
            <circle cx="46" cy="72" r="5.5" fill="#7048F8" />
          </g>

          {/* Right Waving Arm */}
          <g className={animate ? 'doczi-anim-arm-right' : undefined}>
            <path
              d="M143 104C156 96 160 82 153 72"
              stroke="#7048F8"
              strokeWidth="7.5"
              strokeLinecap="round"
            />
            <circle cx="153" cy="70" r="5.5" fill="#7048F8" />
          </g>

          {/* White Rounded Document Body with Folded Top-Right Corner */}
          <g filter="url(#docziCardShadow)">
            <path
              d="M56 50C56 41.1634 63.1634 34 72 34H116L144 62V134C144 142.837 136.837 150 128 150H72C63.1634 150 56 142.837 56 134V50Z"
              fill="#FFFFFF"
              stroke="#7048F8"
              strokeWidth="3.5"
            />
            {/* Purple Folded Corner */}
            <path
              d="M116 34L144 62H124C119.582 62 116 58.4183 116 54V34Z"
              fill="url(#docziFoldGrad)"
            />
          </g>

          {/* Expressive Cartoon Eyes */}
          <ellipse cx="84" cy="84" rx="7" ry="8.5" fill="#1D1645" />
          <ellipse cx="116" cy="84" rx="7" ry="8.5" fill="#1D1645" />
          <circle cx="81.5" cy="80.5" r="2.6" fill="#FFFFFF" />
          <circle cx="113.5" cy="80.5" r="2.6" fill="#FFFFFF" />
          <circle cx="86.5" cy="86.5" r="1.2" fill="#FFFFFF" />
          <circle cx="118.5" cy="86.5" r="1.2" fill="#FFFFFF" />

          {/* Happy Eyebrows */}
          <path
            d="M77 71C80 68.5 85 68.5 88 70.5"
            stroke="#7048F8"
            strokeWidth="2.5"
            strokeLinecap="round"
          />
          <path
            d="M112 70.5C115 68.5 120 68.5 123 71"
            stroke="#7048F8"
            strokeWidth="2.5"
            strokeLinecap="round"
          />

          {/* Rosy Cheeks */}
          <ellipse cx="72" cy="95" rx="6.5" ry="4" fill="#FF648A" fillOpacity="0.35" />
          <ellipse cx="128" cy="95" rx="6.5" ry="4" fill="#FF648A" fillOpacity="0.35" />

          {/* Cheerful Smiling Mouth */}
          {mode === 'celebrating' ? (
            <path
              d="M88 97C92 108 108 108 112 97H88Z"
              fill="#FF648A"
              stroke="#1D1645"
              strokeWidth="2.5"
              strokeLinejoin="round"
            />
          ) : (
            <path
              d="M89 98C93.5 106 106.5 106 111 98"
              stroke="#1D1645"
              strokeWidth="3.2"
              strokeLinecap="round"
            />
          )}

          {/* Doczi Mini Brand Stripe & Emblem on Document Body */}
          <rect
            x="76"
            y="116"
            width="48"
            height="18"
            rx="6"
            fill="#F4F1FF"
            stroke="#7048F8"
            strokeOpacity="0.28"
            strokeWidth="1.5"
          />
          <text
            x="100"
            y="128.5"
            textAnchor="middle"
            fill="#7048F8"
            fontSize="10"
            fontWeight="800"
            letterSpacing="0.06em"
            fontFamily="Plus Jakarta Sans, sans-serif"
          >
            DOCZI
          </text>
        </g>
      </svg>
    </div>
  );
};
