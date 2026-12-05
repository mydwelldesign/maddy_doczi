import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import {
  Check,
  Download,
  Plus,
  Sparkles,
} from 'lucide-react';

interface DocziMascotProps {
  size?: 'sm' | 'md' | 'lg' | 'hero';
  reducedMotion?: boolean;
  mood?: 'happy' | 'scanning' | 'celebrating';
  showWordmark?: boolean;
  darkBackground?: boolean;
}

/**
 * Cute expressive blue Doczi character icon inside a dark indigo rounded squircle,
 * paired with the colorful DOCZI wordmark when showWordmark is enabled.
 */
export const DocziMascotLogo: React.FC<DocziMascotProps> = ({
  size = 'md',
  reducedMotion = false,
  mood = 'happy',
  showWordmark = true,
  darkBackground = false,
}) => {
  const dimensions = {
    sm: { box: 36, textClass: 'text-lg' },
    md: { box: 44, textClass: 'text-2xl' },
    lg: { box: 64, textClass: 'text-3xl' },
    hero: { box: 80, textClass: 'text-4xl' },
  }[size];

  return (
    <div
      className={`inline-flex items-center gap-2.5 select-none ${
        darkBackground ? 'text-white' : 'text-[#1D1645]'
      }`}
    >
      <div
        className={`relative flex items-center justify-center shrink-0 ${
          !reducedMotion && mood === 'celebrating' ? 'animate-bounce' : ''
        }`}
      >
        <svg
          width={dimensions.box}
          height={dimensions.box}
          viewBox="0 0 64 64"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="docziSquircleBg" x1="4" y1="4" x2="60" y2="60" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#261B58" />
              <stop offset="100%" stopColor="#160F38" />
            </linearGradient>
            <linearGradient id="docziCharBody" x1="16" y1="12" x2="48" y2="52" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#6EC6FF" />
              <stop offset="55%" stopColor="#429BFF" />
              <stop offset="100%" stopColor="#5D5FEF" />
            </linearGradient>
          </defs>

          {/* Dark Indigo Rounded Container */}
          <rect
            x="4"
            y="4"
            width="56"
            height="56"
            rx="16"
            fill="url(#docziSquircleBg)"
          />
          <rect
            x="4.75"
            y="4.75"
            width="54.5"
            height="54.5"
            rx="15.25"
            stroke="#7655F6"
            strokeOpacity="0.4"
            strokeWidth="1.5"
          />

          {/* Cute Blue Document Character Body */}
          <rect
            x="16"
            y="13"
            width="32"
            height="38"
            rx="9"
            fill="url(#docziCharBody)"
          />
          {/* Top-right folded ear accent */}
          <path
            d="M39 13L48 22H42C40.3431 22 39 20.6569 39 19V13Z"
            fill="#A8E1FF"
            opacity="0.85"
          />

          {/* Friendly Eyes */}
          <circle cx="26.5" cy="29" r="3.2" fill="#1D1645" />
          <circle cx="25.5" cy="27.9" r="1.15" fill="#FFFFFF" />
          <circle cx="37.5" cy="29" r="3.2" fill="#1D1645" />
          <circle cx="36.5" cy="27.9" r="1.15" fill="#FFFFFF" />

          {/* Rosy Cheeks */}
          <ellipse cx="22.5" cy="32.2" rx="2.2" ry="1.3" fill="#FB789A" opacity="0.65" />
          <ellipse cx="41.5" cy="32.2" rx="2.2" ry="1.3" fill="#FB789A" opacity="0.65" />

          {/* Smile */}
          {mood === 'scanning' ? (
            <circle cx="32" cy="35.5" r="2.5" fill="#1D1645" />
          ) : (
            <path
              d="M28.5 34.5C29.7 37.3 34.3 37.3 35.5 34.5"
              stroke="#1D1645"
              strokeWidth="2.4"
              strokeLinecap="round"
            />
          )}

          {/* Subtle document lines at bottom of mascot */}
          <rect x="22" y="42" width="12" height="2.6" rx="1.3" fill="#FFFFFF" opacity="0.7" />
          <rect x="36" y="42" width="6" height="2.6" rx="1.3" fill="#FFC857" opacity="0.9" />
        </svg>
      </div>

      {showWordmark && (
        <span
          className={`font-extrabold tracking-tight leading-none ${dimensions.textClass} inline-flex items-center`}
        >
          {darkBackground ? (
            <span className="text-white">DOCZI</span>
          ) : (
            <>
              <span className="text-[#FB789A]">D</span>
              <span className="text-[#7655F6]">O</span>
              <span className="text-[#397BFF]">C</span>
              <span className="text-[#FFB82E]">Z</span>
              <span className="text-[#28CFA1]">I</span>
            </>
          )}
        </span>
      )}
    </div>
  );
};

/**
 * Header Wordmark with the dark-indigo mascot squircle and colorful DOCZI lettering
 * matching the reference image.
 */
export const DocziHeaderWordmark: React.FC<{ onClick?: () => void }> = ({ onClick }) => {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="Doczi Home"
      className="inline-flex items-center gap-2.5 text-left group focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7655F6] rounded-xl whitespace-nowrap shrink-0 cursor-pointer"
    >
      <span className="relative flex items-center justify-center w-9 h-9 rounded-xl bg-[#1D1645] shadow-sm group-hover:scale-105 transition-transform duration-150">
        <svg width="28" height="28" viewBox="0 0 48 48" fill="none" aria-hidden="true">
          <defs>
            <linearGradient id="hdrCharGrad" x1="10" y1="8" x2="38" y2="40" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#72CBFF" />
              <stop offset="60%" stopColor="#397BFF" />
              <stop offset="100%" stopColor="#6250F6" />
            </linearGradient>
          </defs>
          <rect x="10" y="7" width="28" height="34" rx="8" fill="url(#hdrCharGrad)" />
          <path d="M30 7L38 15H33C31.3431 15 30 13.6569 30 12V7Z" fill="#B5E6FF" opacity="0.9" />
          <circle cx="19.5" cy="22" r="2.7" fill="#1D1645" />
          <circle cx="18.7" cy="21" r="0.95" fill="#FFFFFF" />
          <circle cx="28.5" cy="22" r="2.7" fill="#1D1645" />
          <circle cx="27.7" cy="21" r="0.95" fill="#FFFFFF" />
          <ellipse cx="16" cy="24.8" rx="1.8" ry="1.1" fill="#FB789A" opacity="0.65" />
          <ellipse cx="32" cy="24.8" rx="1.8" ry="1.1" fill="#FB789A" opacity="0.65" />
          <path
            d="M21 26.8C22 29.2 26 29.2 27 26.8"
            stroke="#1D1645"
            strokeWidth="2.1"
            strokeLinecap="round"
          />
          <rect x="16" y="33.5" width="10" height="2.2" rx="1.1" fill="#FFFFFF" opacity="0.7" />
          <rect x="28" y="33.5" width="4.5" height="2.2" rx="1.1" fill="#FFC857" />
        </svg>
      </span>
      <span className="font-extrabold text-[22px] tracking-wider leading-none inline-flex items-center">
        <span className="text-[#FB789A]">D</span>
        <span className="text-[#7655F6]">O</span>
        <span className="text-[#397BFF]">C</span>
        <span className="text-[#FFB82E]">Z</span>
        <span className="text-[#28CFA1]">I</span>
      </span>
    </button>
  );
};

/* ============================================================================
 * REUSABLE HERO WORKFLOW SUB-COMPONENTS (Sections 5, 6, 7, 17 of Spec)
 * ========================================================================== */

export interface PlaceholderChipProps {
  tag: string;
  variant: 'purple' | 'blue' | 'pink';
  active?: boolean;
  reducedMotion?: boolean;
  className?: string;
}

export const PlaceholderChip: React.FC<PlaceholderChipProps> = ({
  tag,
  variant,
  active = false,
  reducedMotion = false,
  className = '',
}) => {
  const styles = {
    purple:
      'bg-[#F1ECFF] text-[#6B46F6] border-[#7655F6]/30 shadow-[#7655F6]/15',
    blue:
      'bg-[#E8F3FF] text-[#2563EB] border-[#397BFF]/30 shadow-[#397BFF]/15',
    pink:
      'bg-[#FFEBF1] text-[#E11D48] border-[#FB789A]/40 shadow-[#FB789A]/15',
  }[variant];

  return (
    <motion.div
      animate={
        reducedMotion
          ? {}
          : {
              scale: active ? [1, 1.07, 1] : 1,
              y: active ? -3 : 0,
            }
      }
      transition={{ duration: 0.5 }}
      className={`inline-flex items-center px-3 py-1 rounded-full border text-[11px] sm:text-xs font-mono font-bold shadow-md select-none whitespace-nowrap ${styles} ${className}`}
    >
      {tag}
    </motion.div>
  );
};

export interface TemplateCardProps {
  type: 'docx' | 'xlsx';
  fileName: string;
  active?: boolean;
  reducedMotion?: boolean;
}

export const TemplateCard: React.FC<TemplateCardProps> = ({
  type,
  fileName,
  active = false,
  reducedMotion = false,
}) => {
  const isWord = type === 'docx';

  return (
    <motion.div
      whileHover={reducedMotion ? {} : { y: -4, scale: 1.02 }}
      animate={
        reducedMotion
          ? {}
          : {
              y: isWord ? [-3, 3, -3] : [3, -3, 3],
            }
      }
      transition={{
        y: { duration: isWord ? 3.8 : 4.2, repeat: Infinity, ease: 'easeInOut' },
      }}
      className={`rounded-2xl bg-white/95 backdrop-blur-sm p-3.5 sm:p-4 border transition-shadow ${
        isWord ? '-rotate-2' : '-rotate-1'
      } ${
        active
          ? isWord
            ? 'border-[#397BFF]/50 shadow-xl shadow-[#397BFF]/15'
            : 'border-[#28CFA1]/50 shadow-xl shadow-[#28CFA1]/15'
          : 'border-[#1D1645]/10 shadow-lg shadow-[#1D1645]/5'
      }`}
    >
      <div className="flex items-center gap-2.5 mb-3">
        <span
          className={`w-8 h-8 rounded-lg flex items-center justify-center font-extrabold text-sm text-white shrink-0 shadow-xs ${
            isWord
              ? 'bg-gradient-to-br from-[#397BFF] to-[#1D4ED8]'
              : 'bg-gradient-to-br from-[#28CFA1] to-[#0D946B]'
          }`}
        >
          {isWord ? 'W' : 'X'}
        </span>
        <div className="text-left min-w-0">
          <div className="text-[11px] sm:text-xs font-extrabold text-[#1D1645] leading-snug">
            {fileName}
          </div>
          <div className="text-[10px] font-medium text-[#74718B]">
            {isWord ? 'Word Template' : 'Excel Template'}
          </div>
        </div>
      </div>

      {/* Realistic Document or Spreadsheet Content Lines */}
      {isWord ? (
        <div className="space-y-1.5 bg-[#F7F6FF] rounded-xl p-2.5 border border-[#7655F6]/10">
          <div className="h-2 w-4/5 rounded-full bg-[#397BFF]/25" />
          <div className="h-2 w-full rounded-full bg-[#1D1645]/10" />
          <div className="flex items-center gap-1.5">
            <div className="h-2 w-1/3 rounded-full bg-[#1D1645]/10" />
            <div className="h-2.5 w-2/5 rounded-full bg-[#7655F6]/30" />
          </div>
          <div className="h-2 w-3/4 rounded-full bg-[#1D1645]/10" />
        </div>
      ) : (
        <div className="bg-[#F4FBF8] rounded-xl p-2 border border-[#28CFA1]/20 space-y-1">
          <div className="grid grid-cols-3 gap-1">
            <div className="h-2.5 rounded-xs bg-[#28CFA1]/30" />
            <div className="h-2.5 rounded-xs bg-[#28CFA1]/20" />
            <div className="h-2.5 rounded-xs bg-[#28CFA1]/30" />
          </div>
          <div className="grid grid-cols-3 gap-1">
            <div className="h-2.5 rounded-xs bg-[#1D1645]/10" />
            <div className="h-2.5 rounded-xs bg-[#397BFF]/25" />
            <div className="h-2.5 rounded-xs bg-[#1D1645]/10" />
          </div>
          <div className="grid grid-cols-3 gap-1">
            <div className="h-2.5 rounded-xs bg-[#1D1645]/10" />
            <div className="h-2.5 rounded-xs bg-[#1D1645]/10" />
            <div className="h-2.5 rounded-xs bg-[#FB789A]/35" />
          </div>
        </div>
      )}
    </motion.div>
  );
};

/**
 * Crisp inline vector Site Image thumbnail used inside Smart Form and Contract.docx output card
 * so it never suffers from broken external URLs and stays razor-sharp at any DPI.
 */
const SitePhotoMiniThumbnail: React.FC<{ className?: string }> = ({
  className = 'w-16 h-10',
}) => (
  <div
    className={`relative rounded-lg overflow-hidden border border-[#1D1645]/12 bg-gradient-to-b from-[#60A5FA] via-[#93C5FD] to-[#E0F2FE] shrink-0 ${className}`}
  >
    <svg
      viewBox="0 0 120 76"
      className="w-full h-full block"
      fill="none"
      aria-label="Site building photograph preview"
    >
      {/* Sky & Soft Clouds */}
      <circle cx="24" cy="18" r="9" fill="#FFFFFF" opacity="0.75" />
      <circle cx="34" cy="19" r="7" fill="#FFFFFF" opacity="0.75" />
      <circle cx="92" cy="14" r="6" fill="#FFFFFF" opacity="0.6" />
      {/* Modern Commercial Logistics Building */}
      <polygon points="18,58 18,30 56,22 56,58" fill="#E2E8F0" />
      <polygon points="56,22 98,32 98,58 56,58" fill="#CBD5E1" />
      {/* Glass Windows */}
      <rect x="24" y="32" width="26" height="6" rx="1" fill="#38BDF8" opacity="0.85" />
      <rect x="24" y="41" width="26" height="6" rx="1" fill="#0284C7" opacity="0.75" />
      <rect x="62" y="34" width="28" height="5" rx="1" fill="#38BDF8" opacity="0.75" />
      <rect x="62" y="42" width="28" height="5" rx="1" fill="#0284C7" opacity="0.65" />
      {/* Foreground Lawn & Road */}
      <rect x="0" y="56" width="120" height="20" fill="#16A34A" />
      <polygon points="44,76 58,56 76,56 96,76" fill="#64748B" />
    </svg>
  </div>
);

export const SmartFormIllustration: React.FC<{
  activePhase: 0 | 1 | 2 | 3;
  reducedMotion?: boolean;
}> = ({ activePhase, reducedMotion = false }) => {
  const isButtonClicked = activePhase === 2;

  return (
    <motion.div
      animate={
        reducedMotion
          ? {}
          : {
              y: [-2, 2, -2],
            }
      }
      transition={{ duration: 4.5, repeat: Infinity, ease: 'easeInOut' }}
      className="relative rounded-[26px] bg-white/95 backdrop-blur-md border-2 border-[#7655F6]/25 shadow-2xl shadow-[#7655F6]/15 p-4 sm:p-5 text-left"
    >
      {/* Top Mascot Badge */}
      <div className="flex flex-col items-center justify-center -mt-9 mb-2.5">
        <div className="w-11 h-11 rounded-2xl bg-[#1D1645] shadow-md shadow-[#7655F6]/25 flex items-center justify-center border-2 border-white">
          <DocziMascotLogo size="sm" showWordmark={false} reducedMotion={reducedMotion} />
        </div>
        <div className="font-extrabold text-sm sm:text-base text-[#1D1645] mt-1">
          Smart Form
        </div>
      </div>

      {/* Form Fields */}
      <div className="space-y-2.5">
        {/* Field 1: Company Name */}
        <div>
          <div className="text-[10px] font-bold text-[#74718B] mb-1">
            Company Name
          </div>
          <div
            className={`rounded-xl border px-3 py-1.5 text-xs font-bold text-[#1D1645] transition-colors ${
              activePhase >= 1
                ? 'border-[#7655F6]/40 bg-[#F7F6FF]'
                : 'border-[#1D1645]/10 bg-white'
            }`}
          >
            Aurora Logistics Ltd.
          </div>
        </div>

        {/* Field 2: Plot Area (sq.m) */}
        <div>
          <div className="text-[10px] font-bold text-[#74718B] mb-1">
            Plot Area (sq.m)
          </div>
          <div
            className={`rounded-xl border px-3 py-1.5 text-xs font-mono font-bold text-[#1D1645] tabular-nums transition-colors ${
              activePhase >= 1
                ? 'border-[#397BFF]/40 bg-[#F5F9FF]'
                : 'border-[#1D1645]/10 bg-white'
            }`}
          >
            2,450.50
          </div>
        </div>

        {/* Field 3: Total Cost */}
        <div>
          <div className="text-[10px] font-bold text-[#74718B] mb-1">
            Total Cost
          </div>
          <div
            className={`rounded-xl border px-2.5 py-1.5 flex items-center gap-2 text-xs font-mono font-bold text-[#1D1645] tabular-nums transition-colors ${
              activePhase >= 1
                ? 'border-[#FB789A]/45 bg-[#FFF7FA]'
                : 'border-[#1D1645]/10 bg-white'
            }`}
          >
            <span className="w-5 h-5 rounded-full bg-[#7655F6]/15 text-[#7655F6] flex items-center justify-center text-[10px] font-extrabold shrink-0">
              ₹
            </span>
            <span>₹12,50,000</span>
          </div>
        </div>

        {/* Field 4: Site Image */}
        <div>
          <div className="text-[10px] font-bold text-[#74718B] mb-1">
            Site Image
          </div>
          <div className="flex items-center gap-2">
            <SitePhotoMiniThumbnail className="w-20 h-11" />
            <div className="flex-1 h-11 rounded-lg border border-dashed border-[#7655F6]/35 bg-[#F7F6FF] flex items-center justify-center text-[#7655F6]">
              <Plus className="w-4 h-4" />
            </div>
          </div>
        </div>
      </div>

      {/* Decorative Generate Documents Button */}
      <div className="mt-3.5 relative">
        <motion.div
          animate={
            reducedMotion
              ? {}
              : {
                  scale: isButtonClicked ? [1, 0.95, 1.03, 1] : 1,
                }
          }
          transition={{ duration: 0.45 }}
          className="w-full py-2.5 px-3 rounded-xl bg-gradient-to-r from-[#7655F6] via-[#635BFF] to-[#397BFF] text-white text-xs font-extrabold text-center shadow-md shadow-[#7655F6]/30 flex items-center justify-center gap-1.5 select-none"
        >
          <span>Generate Documents</span>
          <Sparkles className="w-3.5 h-3.5 text-[#FFC857]" />
        </motion.div>

        {/* Animated Pointer Cursor Icon matching Reference Image */}
        <motion.div
          animate={
            reducedMotion
              ? {}
              : {
                  x: isButtonClicked ? [4, 0, 4] : 6,
                  y: isButtonClicked ? [4, 0, 4] : 6,
                  scale: isButtonClicked ? [1, 0.88, 1] : 1,
                }
          }
          transition={{ duration: 0.5 }}
          className="pointer-events-none absolute -bottom-3 right-3 drop-shadow-md"
          aria-hidden="true"
        >
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
            <path
              d="M5.5 3.5L19 10.5L12.5 13L16 19.5L13 21L9.5 14.5L5.5 18.5V3.5Z"
              fill="#1E3A8A"
              stroke="#FFFFFF"
              strokeWidth="1.8"
              strokeLinejoin="round"
            />
          </svg>
        </motion.div>
      </div>
    </motion.div>
  );
};

export interface GeneratedDocumentCardProps {
  type: 'docx' | 'xlsx';
  fileName: string;
  statusLabel: string;
  active?: boolean;
  reducedMotion?: boolean;
}

export const GeneratedDocumentCard: React.FC<GeneratedDocumentCardProps> = ({
  type,
  fileName,
  statusLabel,
  active = false,
  reducedMotion = false,
}) => {
  const isWord = type === 'docx';

  return (
    <motion.div
      whileHover={reducedMotion ? {} : { y: -4, scale: 1.02 }}
      animate={
        reducedMotion
          ? {}
          : {
              y: isWord ? [-2, 3, -2] : [3, -2, 3],
              scale: active ? 1.03 : 1,
            }
      }
      transition={{
        y: { duration: isWord ? 4 : 4.4, repeat: Infinity, ease: 'easeInOut' },
        scale: { duration: 0.35 },
      }}
      className={`relative rounded-2xl bg-white/95 backdrop-blur-sm p-3.5 sm:p-4 border text-left transition-shadow ${
        isWord ? 'rotate-2' : 'rotate-1'
      } ${
        active
          ? 'border-[#28CFA1] shadow-xl shadow-[#28CFA1]/20'
          : 'border-[#1D1645]/10 shadow-lg shadow-[#1D1645]/5'
      }`}
    >
      <div className="flex items-center justify-between gap-2 mb-2.5">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className={`w-7 h-7 rounded-lg flex items-center justify-center font-extrabold text-xs text-white shrink-0 ${
              isWord
                ? 'bg-gradient-to-br from-[#397BFF] to-[#1D4ED8]'
                : 'bg-gradient-to-br from-[#28CFA1] to-[#0D946B]'
            }`}
          >
            {isWord ? 'W' : 'X'}
          </span>
          <span className="text-xs font-extrabold text-[#1D1645] truncate">
            {fileName}
          </span>
        </div>

        <span
          className={`w-5 h-5 rounded-full flex items-center justify-center transition-colors ${
            active
              ? 'bg-[#28CFA1] text-white'
              : 'bg-[#28CFA1]/20 text-[#0D946B]'
          }`}
        >
          <Check className="w-3 h-3 stroke-[3]" />
        </span>
      </div>

      {/* Preview Body */}
      {isWord ? (
        <div className="bg-[#F7F6FF] rounded-xl p-2.5 border border-[#7655F6]/10 space-y-2">
          <div className="space-y-1">
            <div className="h-2 w-3/4 rounded-full bg-[#1D1645]/15" />
            <div className="h-2 w-full rounded-full bg-[#1D1645]/10" />
          </div>
          <div className="flex items-center gap-2">
            <SitePhotoMiniThumbnail className="w-16 h-9" />
            <div className="flex-1 space-y-1">
              <div className="h-1.5 w-full rounded-full bg-[#7655F6]/25" />
              <div className="h-1.5 w-4/5 rounded-full bg-[#1D1645]/10" />
              <div className="h-1.5 w-2/3 rounded-full bg-[#28CFA1]/30" />
            </div>
          </div>
        </div>
      ) : (
        <div className="bg-[#F4FBF8] rounded-xl p-2 border border-[#28CFA1]/20 space-y-1">
          <div className="grid grid-cols-3 gap-1">
            <div className="h-3 rounded-xs bg-[#28CFA1]/35" />
            <div className="h-3 rounded-xs bg-[#28CFA1]/25" />
            <div className="h-3 rounded-xs bg-[#28CFA1]/35" />
          </div>
          <div className="grid grid-cols-3 gap-1">
            <div className="h-2.5 rounded-xs bg-[#1D1645]/10" />
            <div className="h-2.5 rounded-xs bg-[#397BFF]/25" />
            <div className="h-2.5 rounded-xs bg-[#28CFA1]/30" />
          </div>
          <div className="grid grid-cols-3 gap-1">
            <div className="h-2.5 rounded-xs bg-[#1D1645]/10" />
            <div className="h-2.5 rounded-xs bg-[#1D1645]/10" />
            <div className="h-2.5 rounded-xs bg-[#28CFA1]/45" />
          </div>
        </div>
      )}

      {/* Green Status Badge Pill */}
      <div className="mt-2.5 flex justify-end">
        <div
          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-gradient-to-r from-[#10B981] to-[#28CFA1] text-white text-[10px] font-extrabold shadow-sm transition-shadow ${
            active ? 'ring-2 ring-[#28CFA1]/40 shadow-md' : ''
          }`}
        >
          <Download className="w-3 h-3 shrink-0" />
          <span>{statusLabel}</span>
        </div>
      </div>
    </motion.div>
  );
};

/**
 * Curved Dashed SVG Connector Arrow between workflow columns
 */
export const AnimatedConnector: React.FC<{
  direction: 'left-to-center' | 'center-to-right';
  active?: boolean;
}> = ({ direction, active = false }) => {
  return (
    <svg
      viewBox="0 0 60 180"
      className="hidden md:block w-11 h-48 shrink-0 overflow-visible pointer-events-none"
      fill="none"
      aria-hidden="true"
    >
      {direction === 'left-to-center' ? (
        <>
          <path
            d="M4 42 C 28 42, 30 72, 54 78"
            stroke={active ? '#7655F6' : '#A78BFA'}
            strokeWidth="2.2"
            strokeDasharray="5 5"
            strokeLinecap="round"
          />
          <path
            d="M48 73 L55 78 L47 82"
            stroke={active ? '#7655F6' : '#A78BFA'}
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M4 138 C 28 138, 30 108, 54 102"
            stroke={active ? '#7655F6' : '#A78BFA'}
            strokeWidth="2.2"
            strokeDasharray="5 5"
            strokeLinecap="round"
          />
          <path
            d="M47 98 L55 102 L48 107"
            stroke={active ? '#7655F6' : '#A78BFA'}
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </>
      ) : (
        <>
          <path
            d="M4 90 C 26 85, 32 58, 54 52"
            stroke={active ? '#28CFA1' : '#7655F6'}
            strokeWidth="2.2"
            strokeDasharray="5 5"
            strokeLinecap="round"
          />
          <path
            d="M47 48 L55 52 L49 58"
            stroke={active ? '#28CFA1' : '#7655F6'}
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M4 98 C 26 104, 32 130, 54 136"
            stroke={active ? '#28CFA1' : '#7655F6'}
            strokeWidth="2.2"
            strokeDasharray="5 5"
            strokeLinecap="round"
          />
          <path
            d="M49 130 L55 136 L47 140"
            stroke={active ? '#28CFA1' : '#7655F6'}
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </>
      )}
    </svg>
  );
};

/**
 * Complete Hero Right Column Animated Product Workflow Illustration (Sections 5, 6, 7)
 * Demonstrates: Word/Excel Templates -> Smart Form -> Generated Documents
 */
export const HeroWorkflowIllustration: React.FC<{
  reducedMotion?: boolean;
}> = ({ reducedMotion = false }) => {
  return (
    <div
      className="relative w-full py-4 select-none"
      aria-label="Animated demonstration showing Doczi converting Word and Excel templates into a Smart Form and generating finished DOCX and XLSX documents"
    >
      {/* Soft Pastel Ambient Glows behind Hero Animation */}
      <div
        className="pointer-events-none absolute -top-6 left-6 w-56 h-56 rounded-full bg-[#7655F6]/15 blur-3xl"
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute top-1/3 left-1/2 -translate-x-1/2 w-64 h-64 rounded-full bg-[#FB789A]/15 blur-3xl"
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute -bottom-6 right-6 w-56 h-56 rounded-full bg-[#28CFA1]/15 blur-3xl"
        aria-hidden="true"
      />

      {/* Doczi Animated Workflow Video in Same Position and Same Size */}
      <div className="relative z-10 w-full rounded-3xl overflow-hidden border-2 border-white/80 bg-white/95 shadow-[0_24px_64px_-16px_rgba(118,85,246,0.22)]">
        <video
          data-testid="doczi-hero-animation-video"
          src="/assets/aistudio/gemini_generated_video_a2fdc2e7_f3e0fc36.mp4"
          autoPlay={!reducedMotion}
          loop
          muted
          playsInline
          controls={false}
          className="w-full h-auto block object-cover aspect-video"
        />
      </div>
    </div>
  );
};

/**
 * Cute, original 3D-style Doczi Document Mascot for the Bottom Call-to-Action Banner (Section 11)
 * Features rounded blue body, friendly blinking eyes, smiling mouth, expressive waving arms,
 * and floating mini documents nearby.
 */
export const DocziBannerMascot: React.FC<{
  reducedMotion?: boolean;
  ctaHovered?: boolean;
}> = ({ reducedMotion = false, ctaHovered = false }) => {
  return (
    <motion.div
      animate={
        reducedMotion
          ? {}
          : {
              y: ctaHovered ? [-5, 2, -5] : [-3, 3, -3],
              rotate: ctaHovered ? [-2, 3, -2] : 0,
            }
      }
      transition={{ duration: 3.6, repeat: Infinity, ease: 'easeInOut' }}
      className="relative w-44 h-36 sm:w-52 sm:h-40 flex items-center justify-center select-none shrink-0"
      aria-hidden="true"
    >
      {/* Soft Purple & Blue Glow Behind Mascot */}
      <div className="absolute inset-2 rounded-full bg-[#397BFF]/30 blur-2xl" />

      <svg
        viewBox="0 0 220 175"
        className="w-full h-full overflow-visible drop-shadow-xl"
        fill="none"
      >
        <defs>
          <linearGradient id="mascot3DBody" x1="65" y1="25" x2="155" y2="155" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#8CE0FF" />
            <stop offset="45%" stopColor="#48A5FF" />
            <stop offset="100%" stopColor="#4E54F0" />
          </linearGradient>
          <linearGradient id="mascot3DSide" x1="60" y1="30" x2="85" y2="150" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#3B82F6" />
            <stop offset="100%" stopColor="#312E81" />
          </linearGradient>
        </defs>

        {/* Left Floating Mini Document Sheet */}
        <g transform="rotate(-18 32 95)">
          <rect
            x="12"
            y="68"
            width="38"
            height="48"
            rx="8"
            fill="#EDE9FE"
            stroke="#C4B5FD"
            strokeWidth="1.5"
          />
          <rect x="19" y="79" width="16" height="4" rx="2" fill="#FB789A" />
          <rect x="19" y="88" width="24" height="3.5" rx="1.75" fill="#A78BFA" />
          <rect x="19" y="95" width="20" height="3.5" rx="1.75" fill="#A78BFA" />
          <rect x="19" y="102" width="14" height="3.5" rx="1.75" fill="#38BDF8" />
        </g>

        {/* Right Floating Mini Document Sheet */}
        <g transform="rotate(16 186 92)">
          <rect
            x="164"
            y="64"
            width="42"
            height="54"
            rx="9"
            fill="#F5F3FF"
            stroke="#C4B5FD"
            strokeWidth="1.5"
          />
          <rect x="172" y="75" width="18" height="4.5" rx="2.25" fill="#A78BFA" />
          <rect x="172" y="85" width="26" height="3.5" rx="1.75" fill="#CBD5E1" />
          <rect x="172" y="92" width="24" height="3.5" rx="1.75" fill="#CBD5E1" />
          <rect x="172" y="99" width="20" height="3.5" rx="1.75" fill="#38BDF8" />
        </g>

        {/* Cute Expressive Left Waving Arm */}
        <path
          d="M68 102 C 48 92, 42 74, 50 64"
          stroke="#60B8FF"
          strokeWidth="10"
          strokeLinecap="round"
        />
        <circle cx="50" cy="63" r="6" fill="#8CE0FF" />

        {/* Cute Expressive Right Arm */}
        <path
          d="M150 105 C 166 96, 172 82, 165 70"
          stroke="#60B8FF"
          strokeWidth="10"
          strokeLinecap="round"
        />
        <circle cx="165" cy="69" r="6" fill="#8CE0FF" />

        {/* 3D Side Depth Layer of Mascot Body */}
        <rect
          x="63"
          y="30"
          width="86"
          height="118"
          rx="22"
          transform="rotate(-6 106 89)"
          fill="url(#mascot3DSide)"
        />

        {/* Main Rounded Blue Document Character Body */}
        <rect
          x="69"
          y="26"
          width="86"
          height="118"
          rx="22"
          transform="rotate(-6 112 85)"
          fill="url(#mascot3DBody)"
          stroke="#BAE6FD"
          strokeWidth="2"
        />

        {/* Top Highlight Sheen */}
        <rect
          x="80"
          y="34"
          width="48"
          height="6"
          rx="3"
          transform="rotate(-6 104 37)"
          fill="#FFFFFF"
          opacity="0.45"
        />

        {/* Friendly Big Eyes */}
        <g transform="rotate(-6 112 85)">
          <ellipse cx="96" cy="74" rx="9" ry="10.5" fill="#1D1645" />
          <circle cx="93" cy="70" r="3.5" fill="#FFFFFF" />
          <circle cx="99" cy="78" r="1.6" fill="#FFFFFF" />

          <ellipse cx="128" cy="74" rx="9" ry="10.5" fill="#1D1645" />
          <circle cx="125" cy="70" r="3.5" fill="#FFFFFF" />
          <circle cx="131" cy="78" r="1.6" fill="#FFFFFF" />

          {/* Rosy Cheeks */}
          <ellipse cx="83" cy="84" rx="6" ry="3.5" fill="#FB789A" opacity="0.65" />
          <ellipse cx="141" cy="84" rx="6" ry="3.5" fill="#FB789A" opacity="0.65" />

          {/* Cheerful Open Smile */}
          <path
            d="M104 84 C 107 93, 117 93, 120 84 Z"
            fill="#1D1645"
          />
          <path
            d="M107 88 C 110 91, 114 91, 117 88"
            stroke="#FB789A"
            strokeWidth="3"
            strokeLinecap="round"
          />

          {/* Subtle Document Content Bars on Mascot Belly */}
          <rect x="88" y="106" width="48" height="6" rx="3" fill="#FFFFFF" opacity="0.55" />
          <rect x="88" y="117" width="32" height="6" rx="3" fill="#FFFFFF" opacity="0.4" />
        </g>

        {/* Golden Sparkles Around Mascot */}
        <path
          d="M52 20L54.5 27.5L62 30L54.5 32.5L52 40L49.5 32.5L42 30L49.5 27.5L52 20Z"
          fill="#FFC857"
        />
        <circle cx="164" cy="36" r="3.5" fill="#FB789A" />
      </svg>
    </motion.div>
  );
};
