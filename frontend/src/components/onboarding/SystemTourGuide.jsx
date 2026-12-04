import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { motion } from 'framer-motion';
import { ArrowLeft, ArrowRight, Check, X } from '@phosphor-icons/react';
import assets from '../../assets';
import { buildTourSteps } from './tourSteps';

/**
 * Fast, smooth typewriter text inside the dark-teal frosted glass coachmark.
 * Keyed by step ID so each step cleanly restarts from character 0.
 * Clicking reveals the entire line immediately.
 */
function TypewriterText({ text, speedMs = 15 }) {
  const [visibleCount, setVisibleCount] = useState(0);
  const fullText = String(text || '');
  const isDone = visibleCount >= fullText.length;

  useEffect(() => {
    if (!fullText) return undefined;
    const interval = setInterval(() => {
      setVisibleCount((prev) => {
        if (prev >= fullText.length) {
          clearInterval(interval);
          return prev;
        }
        return prev + 1;
      });
    }, speedMs);

    return () => clearInterval(interval);
  }, [fullText, speedMs]);

  return (
    <p
      onClick={() => {
        if (!isDone) setVisibleCount(fullText.length);
      }}
      className="text-[12.5px] text-white/85 leading-[19px] min-h-[38px] text-balance cursor-pointer select-none"
    >
      <span>{fullText.slice(0, visibleCount)}</span>
      {!isDone && (
        <span
          aria-hidden="true"
          className="inline-block w-[2px] h-[12px] ml-[2px] align-middle bg-[#4de1af] rounded-full animate-pulse"
        />
      )}
    </p>
  );
}

/**
 * Even-odd SVG path covering the full viewport with a tight rounded cutout
 * around the active target so `backdrop-filter: blur(...)` blurs everything else cleanly.
 */
function buildBlurCutoutClipPath(viewportWidth, viewportHeight, hole) {
  const W = Math.ceil(viewportWidth);
  const H = Math.ceil(viewportHeight);

  if (!hole) {
    return undefined;
  }

  const x = Math.round(hole.left);
  const y = Math.round(hole.top);
  const w = Math.round(hole.width);
  const h = Math.round(hole.height);
  const r = Math.min(9, Math.floor(w / 2), Math.floor(h / 2));

  const outer = `M 0 0 H ${W} V ${H} H 0 Z`;
  const inner = [
    `M ${x + r} ${y}`,
    `H ${x + w - r}`,
    `Q ${x + w} ${y} ${x + w} ${y + r}`,
    `V ${y + h - r}`,
    `Q ${x + w} ${y + h} ${x + w - r} ${y + h}`,
    `H ${x + r}`,
    `Q ${x} ${y + h} ${x} ${y + h - r}`,
    `V ${y + r}`,
    `Q ${x} ${y} ${x + r} ${y}`,
    'Z',
  ].join(' ');

  return `path(evenodd, "${outer} ${inner}")`;
}

/**
 * Hopping & Waving 3D Pivodent Bot.
 * Starts peeking over the top-left of the card waving hello, then hops in a
 * playful parabolic arc right onto the highlighted nav item for each step.
 */
function HoppingWavingBot({ top, left, hopKey, shouldJump }) {
  return (
    <motion.div
      aria-hidden="true"
      initial={{ opacity: 0, top: top + 16, left }}
      animate={{ opacity: 1, top, left }}
      transition={{
        opacity: { duration: 0.2 },
        top: { type: 'spring', stiffness: 220, damping: 22 },
        left: { type: 'spring', stiffness: 220, damping: 22 },
      }}
      style={{ position: 'fixed' }}
      className="z-[92] pointer-events-none select-none w-[84px] h-[64px]"
    >
      {/* Parabolic jump arc + squash-and-stretch landing */}
      <motion.div
        key={`hop-${hopKey}`}
        initial={shouldJump ? { y: 0, scaleX: 1, scaleY: 1, rotate: 0 } : { y: 20, opacity: 0 }}
        animate={
          shouldJump
            ? {
                y: [0, 4, -36, -6, 3, 0],
                scaleX: [1, 1.09, 0.93, 0.99, 1.09, 1],
                scaleY: [1, 0.89, 1.09, 1.01, 0.9, 1],
                rotate: [0, -5, 7, -3, 0],
                opacity: 1,
              }
            : { y: 0, opacity: 1 }
        }
        transition={
          shouldJump
            ? { duration: 0.54, times: [0, 0.14, 0.46, 0.76, 0.88, 1], ease: 'easeInOut' }
            : { type: 'spring', stiffness: 320, damping: 24 }
        }
        style={{ transformOrigin: '50% 100%' }}
        className="relative w-[84px] h-[64px]"
      >
        {/* Mirrored horizontally so the waving hand is on the right side */}
        <div className="relative w-[84px] h-[66px] -scale-x-100">
          {/* Waving Right Arm Layer (pivots cleanly behind shoulder pad) */}
          <motion.img
            src={assets.pivodentBotArm}
            alt=""
            className="absolute inset-0 w-full h-full object-contain z-0"
            style={{ transformOrigin: '36.5% 91.8%' }}
            animate={{ rotate: [0, -15, 12, -14, 10, 0, 0] }}
            transition={{
              duration: 2.0,
              times: [0, 0.14, 0.3, 0.46, 0.62, 0.78, 1],
              repeat: Infinity,
              repeatDelay: 1.0,
              ease: 'easeInOut',
            }}
          />

          {/* Steady Peeking Head & Torso Layer */}
          <img
            src={assets.pivodentBotBody}
            alt="Pivodent Guide Bot"
            className="absolute inset-0 w-full h-full object-contain z-10"
          />
        </div>
      </motion.div>
    </motion.div>
  );
}

export default function SystemTourGuide({
  isOpen,
  user,
  onNavigateTab,
  onClose,
  onComplete,
}) {
  const [stepIndex, setStepIndex] = useState(0);
  const [hasHoppedFromIntro, setHasHoppedFromIntro] = useState(false);
  const [anchor, setAnchor] = useState(null);
  const [viewport, setViewport] = useState(() => ({
    width: typeof window !== 'undefined' ? window.innerWidth : 1280,
    height: typeof window !== 'undefined' ? window.innerHeight : 800,
  }));
  const [cardHeight, setCardHeight] = useState(124);
  const cardRef = useRef(null);

  const steps = useMemo(() => buildTourSteps({ user }), [user]);
  const safeIndex = Math.min(stepIndex, Math.max(0, steps.length - 1));
  const currentStep = steps[safeIndex] || steps[0];
  const targetSelector = currentStep?.target || null;
  const activeStepTab = currentStep?.tab || null;
  const placement = currentStep?.placement || 'right';
  const isFirst = safeIndex === 0;
  const isLast = safeIndex === steps.length - 1;
  const progressPct = Math.round(((safeIndex + 1) / Math.max(1, steps.length)) * 100);

  // On Step 1, peek & wave on the card first (~1.25s), then playfully hop onto the pinned nav item
  useEffect(() => {
    if (!isOpen || hasHoppedFromIntro) return undefined;
    const timer = setTimeout(() => {
      setHasHoppedFromIntro(true);
    }, 1250);
    return () => clearTimeout(timer);
  }, [isOpen, hasHoppedFromIntro]);

  // Switch live dashboard tab behind the spotlight
  useEffect(() => {
    if (!isOpen || !activeStepTab || !onNavigateTab) return;
    onNavigateTab(activeStepTab);
  }, [isOpen, activeStepTab, onNavigateTab]);

  // Measure target element bounding box (fallback to mobile menu trigger on narrow screens)
  const measureAnchor = useCallback(() => {
    if (!isOpen || !targetSelector) {
      setAnchor(null);
      return;
    }

    const readVisibleRect = (selector) => {
      const el = document.querySelector(selector);
      if (!el) return null;
      const r = el.getBoundingClientRect();
      if (
        r.width > 0 &&
        r.height > 0 &&
        r.bottom > 0 &&
        r.top < window.innerHeight &&
        r.right > 0 &&
        r.left < window.innerWidth
      ) {
        return {
          top: r.top,
          left: r.left,
          right: r.right,
          bottom: r.bottom,
          width: r.width,
          height: r.height,
        };
      }
      return null;
    };

    const primary = readVisibleRect(targetSelector);
    if (primary) {
      setAnchor({ rect: primary, mode: placement });
      return;
    }

    const mobileMenu = readVisibleRect('[data-tour="mobile-menu"]');
    if (mobileMenu) {
      setAnchor({ rect: mobileMenu, mode: 'bottom-start' });
      return;
    }

    setAnchor(null);
  }, [isOpen, targetSelector, placement]);

  useEffect(() => {
    if (!isOpen) return undefined;

    const update = () => {
      setViewport({ width: window.innerWidth, height: window.innerHeight });
      measureAnchor();
    };

    const rafId = requestAnimationFrame(update);
    const timerId = setTimeout(update, 110);

    window.addEventListener('resize', update);
    window.addEventListener('scroll', update, true);

    return () => {
      cancelAnimationFrame(rafId);
      clearTimeout(timerId);
      window.removeEventListener('resize', update);
      window.removeEventListener('scroll', update, true);
    };
  }, [isOpen, safeIndex, measureAnchor]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const rafId = requestAnimationFrame(() => {
      if (!cardRef.current) return;
      const h = cardRef.current.getBoundingClientRect().height;
      if (h > 0 && Math.abs(h - cardHeight) > 2) {
        setCardHeight(h);
      }
    });
    return () => cancelAnimationFrame(rafId);
  }, [isOpen, safeIndex, viewport.width, cardHeight]);

  const handleFinish = useCallback(() => {
    if (onNavigateTab) {
      onNavigateTab('overview');
    }
    if (onComplete) {
      onComplete();
    } else if (onClose) {
      onClose();
    }
  }, [onComplete, onClose, onNavigateTab]);

  const handleSkip = useCallback(() => {
    if (onClose) {
      onClose();
    }
  }, [onClose]);

  const handleNext = useCallback(() => {
    setHasHoppedFromIntro(true);
    if (safeIndex < steps.length - 1) {
      setStepIndex((prev) => prev + 1);
    } else {
      handleFinish();
    }
  }, [safeIndex, steps.length, handleFinish]);

  const handleBack = useCallback(() => {
    setHasHoppedFromIntro(true);
    if (safeIndex > 0) {
      setStepIndex((prev) => prev - 1);
    }
  }, [safeIndex]);

  useEffect(() => {
    if (!isOpen) return undefined;

    const handleKeyDown = (e) => {
      const tag = (e.target?.tagName || '').toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return;

      if (e.key === 'Escape') {
        e.preventDefault();
        handleSkip();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        handleNext();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        handleBack();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, handleNext, handleBack, handleSkip]);

  if (!isOpen || !currentStep) return null;

  // Tight 2px cutout directly hugging the highlighted element
  const pad = 2;
  const hole = anchor?.rect
    ? {
        top: Math.max(2, anchor.rect.top - pad),
        left: Math.max(2, anchor.rect.left - pad),
        width: anchor.rect.width + pad * 2,
        height: anchor.rect.height + pad * 2,
        right: Math.max(2, anchor.rect.left - pad) + anchor.rect.width + pad * 2,
        bottom: Math.max(2, anchor.rect.top - pad) + anchor.rect.height + pad * 2,
      }
    : null;

  const blurClipPath = buildBlurCutoutClipPath(viewport.width, viewport.height, hole);

  // Position dark-teal frosted glass card beside the target
  const sideMargin = 16;
  const topHeadroom = 82;
  const bottomMargin = 16;
  const cardWidth = Math.min(340, viewport.width - sideMargin * 2);
  let cardTop = topHeadroom + 12;
  let cardLeft = sideMargin;
  let pointerSide = 'none'; // 'left' | 'top' | 'none'
  let pointerPos = 24;

  if (hole) {
    if (anchor.mode === 'right') {
      const desiredLeft = hole.right + 16;
      const centerY = hole.top + hole.height / 2;
      const clampedTop = Math.max(
        topHeadroom,
        Math.min(centerY - cardHeight / 2, viewport.height - cardHeight - bottomMargin)
      );
      cardLeft = Math.min(desiredLeft, viewport.width - cardWidth - sideMargin);
      cardTop = clampedTop;
      pointerSide = 'left';
      pointerPos = Math.max(22, Math.min(centerY - clampedTop, cardHeight - 22));
    } else if (anchor.mode === 'bottom-end') {
      cardTop = Math.min(
        Math.max(topHeadroom, hole.bottom + 72),
        viewport.height - cardHeight - bottomMargin
      );
      cardLeft = Math.max(
        sideMargin,
        Math.min(hole.right - cardWidth, viewport.width - cardWidth - sideMargin)
      );
      pointerSide = 'top';
      pointerPos = Math.max(22, Math.min(hole.left + hole.width / 2 - cardLeft, cardWidth - 22));
    } else {
      cardTop = Math.min(
        Math.max(topHeadroom, hole.bottom + 72),
        viewport.height - cardHeight - bottomMargin
      );
      cardLeft = Math.max(sideMargin, Math.min(hole.left, viewport.width - cardWidth - sideMargin));
      pointerSide = 'top';
      pointerPos = Math.max(22, Math.min(hole.left + hole.width / 2 - cardLeft, cardWidth - 22));
    }
  }

  // Compute where the Hopping Bot lands:
  // - Step 1 intro: peeks on top-left of the glass card waving hello
  // - After waving (and on all sidebar steps): hops directly onto the top-right edge of the highlighted nav item!
  // - For top-header steps (near y=0 where there's no headroom above header): hops back onto top-left of the glass card!
  const canPerchOnTarget = Boolean(hole && anchor?.mode === 'right' && hole.top >= 64);
  const isPerchedOnTarget = hasHoppedFromIntro && canPerchOnTarget;

  const botTop = isPerchedOnTarget
    ? Math.round(hole.top - 59)
    : Math.round(cardTop - 60);
  const botLeft = isPerchedOnTarget
    ? Math.round(Math.max(8, hole.right - 76))
    : Math.round(cardLeft + 14);

  const hopKey = `${currentStep.id}-${isPerchedOnTarget ? 'pin' : 'card'}`;
  const shouldJump = hasHoppedFromIntro || safeIndex > 0;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Quick Start ${safeIndex + 1} of ${steps.length}: ${currentStep.title}`}
      className="fixed inset-0 z-[90] pointer-events-none"
      style={{ fontFamily: "'DM Sans', sans-serif" }}
    >
      {/* Seamless Frosted-Blur Backdrop */}
      <motion.div
        aria-hidden="true"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.22 }}
        className="fixed inset-0 pointer-events-auto"
        style={{
          backgroundColor: 'rgba(8, 26, 24, 0.48)',
          backdropFilter: 'blur(5px)',
          WebkitBackdropFilter: 'blur(5px)',
          clipPath: blurClipPath,
          WebkitClipPath: blurClipPath,
        }}
      />

      {/* Tight, Subtle Glow Ring Hugging the Active Element */}
      {hole && (
        <motion.div
          aria-hidden="true"
          initial={false}
          animate={{
            top: hole.top,
            left: hole.left,
            width: hole.width,
            height: hole.height,
          }}
          transition={{ type: 'spring', stiffness: 420, damping: 34 }}
          className="fixed pointer-events-none rounded-[9px] border border-[#6ee7b7]/80"
          style={{
            boxShadow:
              '0 0 0 3px rgba(0, 176, 116, 0.2), 0 8px 22px rgba(0, 0, 0, 0.2)',
          }}
        />
      )}

      {/* Playful Hopping & Waving Pivodent Bot */}
      <HoppingWavingBot
        top={botTop}
        left={botLeft}
        hopKey={hopKey}
        shouldJump={shouldJump}
      />

      {/* Sleek Dark-Teal Frosted Glass Card */}
      <motion.div
        ref={cardRef}
        initial={{ opacity: 0, scale: 0.96, top: cardTop, left: cardLeft }}
        animate={{ opacity: 1, scale: 1, top: cardTop, left: cardLeft }}
        transition={{ type: 'spring', stiffness: 360, damping: 30 }}
        style={{
          position: 'fixed',
          width: cardWidth,
          backgroundColor: 'rgba(7, 36, 33, 0.88)',
          backdropFilter: 'blur(18px)',
          WebkitBackdropFilter: 'blur(18px)',
          boxShadow:
            '0 22px 48px rgba(3, 18, 16, 0.42), inset 0 1px 0 rgba(255, 255, 255, 0.14)',
        }}
        className="pointer-events-auto relative z-[91] rounded-2xl border border-white/15"
      >
        {/* Crisp Centered Directional Glass Pointer */}
        {pointerSide === 'left' && (
          <span
            aria-hidden="true"
            style={{
              top: pointerPos - 5,
              backgroundColor: 'rgba(7, 36, 33, 0.94)',
            }}
            className="absolute -left-[5.5px] size-[10px] rotate-45 border-l border-b border-white/15 pointer-events-none"
          />
        )}
        {pointerSide === 'top' && (
          <span
            aria-hidden="true"
            style={{
              left: pointerPos - 5,
              backgroundColor: 'rgba(7, 36, 33, 0.94)',
            }}
            className="absolute -top-[5.5px] size-[10px] rotate-45 border-l border-t border-white/15 pointer-events-none"
          />
        )}

        <div className="p-4">
          {/* Clean Top Row */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <h3 className="text-[14.5px] font-semibold text-white tracking-[-0.01em] leading-tight truncate">
                {currentStep.title}
              </h3>
              <span className="text-[11px] font-medium text-[#7eeac2] tabular-nums shrink-0">
                {safeIndex + 1}/{steps.length}
              </span>
            </div>

            <button
              type="button"
              onClick={handleSkip}
              aria-label="Close Quick Start"
              className="size-6 -mr-1 -mt-0.5 rounded-lg text-white/45 hover:text-white hover:bg-white/10 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
            >
              <X size={13} weight="bold" />
            </button>
          </div>

          {/* Typewriter Line */}
          <div className="mt-1.5">
            <TypewriterText key={currentStep.id} text={currentStep.description} />
          </div>

          {/* Minimal Bottom Actions */}
          <div className="mt-3 flex items-center justify-between gap-2">
            <span className="text-[10.5px] text-white/35 select-none">
              Esc to close
            </span>

            <div className="flex items-center gap-1.5">
              {!isFirst && (
                <button
                  type="button"
                  onClick={handleBack}
                  aria-label="Previous step"
                  className="size-7 rounded-lg border border-white/15 bg-white/[0.06] hover:bg-white/15 text-white/85 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
                >
                  <ArrowLeft size={12} weight="bold" />
                </button>
              )}

              <button
                type="button"
                onClick={handleNext}
                className="h-7 px-3 rounded-lg bg-[#00B074] hover:bg-[#00c482] text-white text-[12px] font-semibold flex items-center gap-1 shadow-[0_4px_12px_rgba(0,176,116,0.3)] transition-colors cursor-pointer"
              >
                <span>{isLast ? 'Done' : 'Next'}</span>
                {isLast ? <Check size={12} weight="bold" /> : <ArrowRight size={12} weight="bold" />}
              </button>
            </div>
          </div>
        </div>

        {/* Ultra-Slim Bottom Progress Track */}
        <div className="h-[2.5px] w-full bg-white/10 rounded-b-2xl overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-[#00B074] to-[#6ee7b7] transition-all duration-300 ease-out"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </motion.div>
    </div>
  );
}
