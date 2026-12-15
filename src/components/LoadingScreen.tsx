import React, { useCallback, useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { SaanbiLogo } from './SaanbiLogo';

interface LoadingScreenProps {
  onComplete: () => void;
}

type IntroPhase = 'idle' | 'cutting' | 'revealHold' | 'centering' | 'docking' | 'done';

interface DockTarget {
  dx: number;
  dy: number;
  scale: number;
}

const BASE_LOGO_SIZE = 96;

export const LoadingScreen: React.FC<LoadingScreenProps> = ({ onComplete }) => {
  const [phase, setPhase] = useState<IntroPhase>('idle');
  const [isHovering, setIsHovering] = useState(false);
  const [cutSpan, setCutSpan] = useState<number>(() => {
    if (typeof window === 'undefined') return 260;
    return window.innerWidth < 640 ? 142 : Math.min(280, Math.round(window.innerWidth * 0.24));
  });
  const [dockTarget, setDockTarget] = useState<DockTarget>({ dx: 0, dy: -360, scale: 0.375 });

  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;
  const startedRef = useRef(false);
  const completedRef = useRef(false);
  const timersRef = useRef<number[]>([]);

  const clearAllTimers = useCallback(() => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  }, []);

  const finishIntro = useCallback(() => {
    if (completedRef.current) return;
    completedRef.current = true;
    clearAllTimers();
    setPhase('done');
    onCompleteRef.current();
  }, [clearAllTimers]);

  const measureNavbarDock = useCallback((): DockTarget => {
    const anchor = document.getElementById('saanbi-navbar-logo-anchor');
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    if (!anchor) {
      return {
        dx: 0,
        dy: -(vh / 2) + 32,
        scale: 36 / BASE_LOGO_SIZE,
      };
    }
    const rect = anchor.getBoundingClientRect();
    const targetCenterX = rect.left + rect.width / 2;
    const targetCenterY = rect.top + rect.height / 2;
    return {
      dx: targetCenterX - vw / 2,
      dy: targetCenterY - vh / 2,
      scale: rect.width > 0 ? rect.width / BASE_LOGO_SIZE : 36 / BASE_LOGO_SIZE,
    };
  }, []);

  // Keep cutSpan responsive while waiting in idle state
  useEffect(() => {
    const onResize = () => {
      setCutSpan(
        window.innerWidth < 640 ? 142 : Math.min(280, Math.round(window.innerWidth * 0.24))
      );
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // Lock background scroll while full-screen intro is active
  useEffect(() => {
    if (phase === 'idle' || phase === 'cutting' || phase === 'revealHold' || phase === 'centering') {
      const prevOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
      return () => {
        document.body.style.overflow = prevOverflow;
      };
    }
    return undefined;
  }, [phase]);

  // Cleanup any active timers on unmount
  useEffect(() => {
    return () => clearAllTimers();
  }, [clearAllTimers]);

  const handleTriggerCut = useCallback(() => {
    if (startedRef.current) return;
    startedRef.current = true;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced) {
      setDockTarget(measureNavbarDock());
      setPhase('docking');
      timersRef.current.push(window.setTimeout(() => finishIntro(), 220));
      return;
    }

    setPhase('cutting');
    timersRef.current.push(window.setTimeout(() => setPhase('revealHold'), 1180));
    timersRef.current.push(window.setTimeout(() => setPhase('centering'), 1720));
    timersRef.current.push(
      window.setTimeout(() => {
        setDockTarget(measureNavbarDock());
        setPhase('docking');
      }, 2200)
    );
    timersRef.current.push(window.setTimeout(() => finishIntro(), 2960));
  }, [finishIntro, measureNavbarDock]);

  // Allow Enter or Space key to trigger the scissor cut while in idle state
  useEffect(() => {
    if (phase !== 'idle') return undefined;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        handleTriggerCut();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [phase, handleTriggerCut]);

  if (phase === 'done') return null;

  const isIdle = phase === 'idle';
  const isCutting = phase === 'cutting';
  const isRevealHold = phase === 'revealHold';
  const isCentering = phase === 'centering';
  const isDocking = phase === 'docking';
  const wordmarkRevealed = isCutting || isRevealHold || isCentering;

  const logoAnimate = isIdle
    ? { x: -cutSpan, y: 0, scale: isHovering ? 1.07 : 1, opacity: 1 }
    : isCutting || isRevealHold
      ? { x: cutSpan, y: 0, scale: 1, opacity: 1 }
      : isCentering
        ? { x: 0, y: 0, scale: 1.06, opacity: 1 }
        : {
            x: dockTarget.dx,
            y: dockTarget.dy,
            scale: dockTarget.scale,
            opacity: 1,
          };

  const logoTransition = isIdle
    ? { type: 'spring' as const, stiffness: 260, damping: 22 }
    : isCutting
      ? { duration: 1.16, ease: [0.37, 0, 0.25, 1] as const }
      : isRevealHold
        ? { duration: 0.2 }
        : isCentering
          ? { duration: 0.46, ease: [0.22, 1, 0.36, 1] as const }
          : { duration: 0.74, ease: [0.22, 1, 0.36, 1] as const };

  return (
    <div
      data-intro-phase={phase}
      role={isIdle ? 'button' : undefined}
      tabIndex={isIdle ? 0 : undefined}
      aria-label={isIdle ? 'Klik untuk menggunting dan membuka SAANBI' : undefined}
      onClick={isIdle ? handleTriggerCut : undefined}
      onMouseEnter={() => isIdle && setIsHovering(true)}
      onMouseLeave={() => setIsHovering(false)}
      className={`fixed inset-0 z-[70] select-none outline-none ${
        isDocking ? 'pointer-events-none' : isIdle ? 'cursor-pointer pointer-events-auto' : 'pointer-events-auto'
      }`}
    >
      {/* Full-screen opening backdrop that fades away as the logo flies and shrinks into the Navbar */}
      <motion.div
        initial={{ opacity: 1 }}
        animate={{ opacity: isDocking ? 0 : 1 }}
        transition={{ duration: 0.56, ease: [0.22, 1, 0.36, 1] }}
        className="absolute inset-0 bg-white dark:bg-black"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'radial-gradient(circle at 50% 50%, rgba(36, 59, 255, 0.16) 0%, rgba(36, 59, 255, 0.04) 32%, transparent 64%)',
          }}
        />
      </motion.div>

      {/* Center Stage: Dashed Cut Guide (Idle) + Wordmark Cut-Reveal + S-Scissors Logo */}
      <div className="relative flex h-full w-full items-center justify-center overflow-hidden">
        {/* Interactive Idle State: Dashed horizontal cut guide + click instruction */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: isIdle ? 1 : 0 }}
          transition={{ duration: 0.25 }}
          className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-6"
        >
          {/* Dashed cutting track spanning between the poised scissor blades and the right end */}
          <div
            aria-hidden="true"
            style={{ width: Math.max(160, cutSpan * 1.65) }}
            className="border-t-2 border-dashed border-black/25 dark:border-white/25 transition-colors duration-300"
          />

          {/* Clear tactile CTA prompt beneath the cut line */}
          <motion.div
            animate={isIdle ? { y: [0, -3, 0] } : { y: 0 }}
            transition={{ duration: 2.2, repeat: Infinity, ease: 'easeInOut' }}
            className="mt-10 flex flex-col items-center gap-2.5 text-center"
          >
            <span
              className={`inline-flex items-center gap-2.5 rounded-full border px-5 py-2 text-xs sm:text-sm font-semibold tracking-wide transition-all duration-200 ${
                isHovering
                  ? 'border-[#243BFF] bg-[#243BFF] text-white shadow-[0_0_28px_rgba(36,59,255,0.45)]'
                  : 'border-black/15 bg-black/[0.04] text-[#05060A] dark:border-white/20 dark:bg-white/[0.06] dark:text-white'
              }`}
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  isHovering ? 'bg-white' : 'bg-[#243BFF] dark:bg-[#7C94FF]'
                } animate-pulse`}
              />
              Klik untuk Menggunting &amp; Masuk
            </span>
            <span className="font-mono text-[10px] sm:text-[11px] uppercase tracking-[0.22em] text-[#4A5164] dark:text-white/50">
              SAANBI · Personal Barber Reservation
            </span>
          </motion.div>
        </motion.div>

        {/* Wordmark "SAANBI" sliced open cleanly behind the moving scissors */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{
            opacity: isCutting || isRevealHold ? 1 : 0,
            scale: isCentering || isDocking ? 0.94 : 1,
            y: isCentering || isDocking ? -8 : 0,
          }}
          transition={{ duration: isCentering ? 0.32 : 0.14, ease: [0.22, 1, 0.36, 1] }}
          className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-6"
        >
          <div className="relative flex flex-col items-center">
            <motion.div
              initial={{ clipPath: 'inset(0% 100% 0% 0%)', scaleY: 0.88 }}
              animate={
                wordmarkRevealed
                  ? { clipPath: 'inset(0% 0% 0% 0%)', scaleY: 1 }
                  : { clipPath: 'inset(0% 100% 0% 0%)', scaleY: 0.88 }
              }
              transition={{ duration: 1.08, ease: [0.37, 0, 0.25, 1] }}
              className="relative px-3"
            >
              <p className="font-display text-4xl sm:text-6xl font-extrabold tracking-[0.26em] pl-[0.26em] text-[#05060A] dark:text-white select-none">
                SAANBI
              </p>
            </motion.div>

            {/* Luminous razor cut-line following the scissor sweep */}
            <motion.div
              aria-hidden="true"
              initial={{ scaleX: 0, opacity: 0 }}
              animate={
                isCutting
                  ? { scaleX: [0, 1, 1], opacity: [0, 0.95, 0.35] }
                  : isRevealHold
                    ? { scaleX: 1, opacity: 0 }
                    : { scaleX: 0, opacity: 0 }
              }
              transition={{ duration: isCutting ? 1.1 : 0.25, ease: [0.37, 0, 0.25, 1] }}
              style={{ transformOrigin: 'left center' }}
              className="mt-2.5 h-[2px] w-56 sm:w-80 rounded-full bg-gradient-to-r from-transparent via-[#243BFF] to-[#9EB2FF]"
            />

            {/* Minimal subtitle unveiled behind the cut */}
            <motion.p
              initial={{ opacity: 0, y: 6 }}
              animate={isCutting || isRevealHold ? { opacity: 0.72, y: 0 } : { opacity: 0, y: 6 }}
              transition={{ duration: 0.42, delay: isCutting ? 0.5 : 0, ease: [0.22, 1, 0.36, 1] }}
              className="mt-3 font-mono text-[10px] sm:text-xs uppercase tracking-[0.24em] text-[#4A5164] dark:text-white/65"
            >
              Personal Barber Reservation · @saannbi
            </motion.p>
          </div>
        </motion.div>

        {/* S-Scissors Brand Logo: Poised (Idle) -> Snips open SAANBI -> Centers -> Shrinks & Docks into Navbar */}
        <motion.div
          initial={{ x: -cutSpan, y: 0, scale: 0.9, opacity: 0 }}
          animate={logoAnimate}
          transition={logoTransition}
          style={{ width: BASE_LOGO_SIZE, height: BASE_LOGO_SIZE }}
          className="relative z-10 flex items-center justify-center text-[#05060A] dark:text-white will-change-transform"
        >
          {/* Subtle cobalt aura when hovering in idle or centering before flight */}
          <motion.div
            aria-hidden="true"
            initial={{ opacity: 0, scale: 0.7 }}
            animate={{
              opacity: isCentering ? 0.55 : isIdle && isHovering ? 0.38 : 0,
              scale: isCentering ? 1.28 : isIdle && isHovering ? 1.15 : 0.7,
            }}
            transition={{ duration: 0.32 }}
            className="pointer-events-none absolute inset-0 rounded-full blur-2xl bg-[#243BFF]/45"
          />

          <SaanbiLogo
            className="h-full w-full drop-shadow-[0_10px_28px_rgba(36,59,255,0.22)]"
            bladeAngle={isIdle ? (isHovering ? 24 : 16) : 0}
            isSnipping={isCutting}
          />
        </motion.div>
      </div>
    </div>
  );
};
