import React, { useState } from 'react';
import { Loader2, Sparkles } from 'lucide-react';
import { soundManager, type SoundEventName } from '../utils/soundManager.ts';

export type PlayfulButtonVariant =
  | 'primary'
  | 'mint'
  | 'pink'
  | 'yellow'
  | 'sky'
  | 'navy'
  | 'secondary'
  | 'ghost'
  | 'danger';

interface PlayfulButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: PlayfulButtonVariant;
  size?: 'sm' | 'md' | 'lg';
  loading?: boolean;
  loadingText?: string;
  soundEvent?: SoundEventName | null;
  celebratory?: boolean;
  reducedMotion?: boolean;
  icon?: React.ReactNode;
}

export const PlayfulButton: React.FC<PlayfulButtonProps> = ({
  variant = 'primary',
  size = 'md',
  loading = false,
  loadingText,
  soundEvent = 'click',
  celebratory = false,
  reducedMotion = false,
  icon,
  children,
  className = '',
  disabled,
  onClick,
  ...rest
}) => {
  const [pressed, setPressed] = useState(false);

  const isDisabled = Boolean(disabled || loading);

  const variantClasses: Record<PlayfulButtonVariant, string> = {
    primary:
      'bg-gradient-to-r from-[#7048F8] to-[#397BFF] hover:from-[#623CE6] hover:to-[#2C6EEF] text-white border border-[#5E38E0] shadow-sm shadow-[#7048F8]/20 hover:shadow-md hover:shadow-[#7048F8]/25',
    mint:
      'bg-[#28CFA1] hover:bg-[#20B88D] text-[#0D3B2E] font-bold border border-[#1EB389] shadow-xs hover:shadow-sm',
    pink:
      'bg-[#FF648A] hover:bg-[#F25078] text-white font-bold border border-[#E6456D] shadow-xs hover:shadow-sm',
    yellow:
      'bg-[#FFCA55] hover:bg-[#F2BC44] text-[#1D1645] font-bold border border-[#E5B038] shadow-xs hover:shadow-sm',
    sky:
      'bg-[#397BFF] hover:bg-[#296BEE] text-white font-bold border border-[#2460DA] shadow-xs hover:shadow-sm',
    navy:
      'bg-[#1D1645] hover:bg-[#2B2260] text-white border border-[#140F33] shadow-xs hover:shadow-sm',
    secondary:
      'bg-white hover:bg-[#F7F6FF] text-[#1D1645] border border-[#1D1645]/12 shadow-2xs hover:border-[#7048F8]/40',
    ghost:
      'bg-transparent hover:bg-[#7048F8]/8 text-[#1D1645] border border-transparent',
    danger:
      'bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200',
  };

  const sizeClasses = {
    sm: 'px-3.5 py-1.5 text-xs rounded-xl gap-1.5 min-h-[36px]',
    md: 'px-4 py-2.5 text-sm rounded-xl gap-2 min-h-[42px]',
    lg: 'px-6 py-3 text-sm sm:text-base rounded-2xl gap-2.5 min-h-[48px]',
  }[size];

  const motionClasses = reducedMotion
    ? 'transition-colors duration-150'
    : `transition-all duration-150 ease-out ${
        !isDisabled
          ? pressed
            ? 'scale-[0.96]'
            : celebratory
              ? 'hover:-translate-y-0.5 hover:scale-[1.02] active:scale-[0.96]'
              : 'hover:-translate-y-0.5 active:scale-[0.96]'
          : ''
      }`;

  const handleClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (isDisabled) {
      e.preventDefault();
      return;
    }
    if (!reducedMotion) {
      setPressed(true);
      window.setTimeout(() => setPressed(false), 140);
    }
    if (soundEvent) {
      soundManager.play(soundEvent);
    }
    onClick?.(e);
  };

  return (
    <button
      type={rest.type || 'button'}
      disabled={isDisabled}
      onClick={handleClick}
      className={`group relative inline-flex items-center justify-center font-semibold whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7048F8] disabled:opacity-50 disabled:cursor-not-allowed ${variantClasses[variant]} ${sizeClasses} ${motionClasses} ${className}`}
      {...rest}
    >
      {loading ? (
        <>
          <Loader2 className="w-4 h-4 animate-spin shrink-0" />
          <span>{loadingText || children}</span>
        </>
      ) : (
        <>
          {icon && <span className="shrink-0">{icon}</span>}
          <span>{children}</span>
          {celebratory && !reducedMotion && !isDisabled && (
            <Sparkles className="w-3.5 h-3.5 opacity-90 group-hover:rotate-12 transition-transform shrink-0" />
          )}
        </>
      )}
    </button>
  );
};

export const ConfettiBurst: React.FC<{ active: boolean; reducedMotion?: boolean }> = ({
  active,
  reducedMotion = false,
}) => {
  if (!active || reducedMotion) return null;

  const pieces = [
    { color: '#7048F8', left: '12%', delay: '0ms', rot: '-25deg' },
    { color: '#FF648A', left: '22%', delay: '40ms', rot: '18deg' },
    { color: '#FFCA55', left: '34%', delay: '20ms', rot: '-12deg' },
    { color: '#28CFA1', left: '46%', delay: '60ms', rot: '30deg' },
    { color: '#397BFF', left: '58%', delay: '10ms', rot: '-22deg' },
    { color: '#7048F8', left: '68%', delay: '50ms', rot: '15deg' },
    { color: '#FF648A', left: '78%', delay: '30ms', rot: '-18deg' },
    { color: '#FFCA55', left: '88%', delay: '70ms', rot: '25deg' },
  ];

  return (
    <div
      className="pointer-events-none absolute inset-x-0 top-0 h-28 overflow-hidden z-20"
      aria-hidden="true"
    >
      {pieces.map((p, idx) => (
        <span
          key={idx}
          style={{
            backgroundColor: p.color,
            left: p.left,
            animationDelay: p.delay,
            transform: `rotate(${p.rot})`,
          }}
          className="absolute top-2 w-2.5 h-4 rounded-xs animate-bounce opacity-90"
        />
      ))}
    </div>
  );
};
