import React from 'react';
import {motion} from 'motion/react';

interface CreovaPreloaderProps {
  reducedMotion?: boolean;
}

/**
 * Glassmorphic preloading overlay:
 * 1. Renders a multi-layered frosted crystal glass section card over soft diffused
 *    ambient color depth, revealing the CREOVA emblem and wordmark smoothly.
 * 2. Glides a broad, softly feathered glass light reflection from the top-left
 *    corner to the bottom-right corner — organic and milky like real glass, never
 *    harsh or laser-like.
 */
export const CreovaPreloader: React.FC<CreovaPreloaderProps> = ({reducedMotion = false}) => {
  return (
    <motion.div
      key="creova-splash"
      data-testid="creova-preloader"
      initial={{opacity: 1}}
      animate={{opacity: 1}}
      exit={
        reducedMotion
          ? {opacity: 0}
          : {
              opacity: 0,
              scale: 1.02,
            }
      }
      transition={{duration: reducedMotion ? 0.12 : 0.38, ease: [0.16, 1, 0.3, 1]}}
      className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[var(--bg-canvas)] overflow-hidden select-none"
      aria-label="Loading CREOVA Creative Studio"
    >
      {/* Soft diffused color depth behind the frosted glass pane */}
      <motion.div
        aria-hidden="true"
        initial={reducedMotion ? {opacity: 0.55} : {opacity: 0, scale: 0.88}}
        animate={
          reducedMotion
            ? {opacity: 0.55}
            : {opacity: [0, 0.65, 0.52], scale: [0.88, 1.04, 1]}
        }
        transition={{duration: reducedMotion ? 0.1 : 1.6, ease: [0.16, 1, 0.3, 1]}}
        className="pointer-events-none absolute -translate-x-20 -translate-y-16 h-72 w-72 rounded-full blur-3xl will-change-transform"
        style={{
          background:
            'radial-gradient(circle, color-mix(in srgb, var(--accent) 30%, transparent) 0%, transparent 72%)',
        }}
      />
      <motion.div
        aria-hidden="true"
        initial={reducedMotion ? {opacity: 0.45} : {opacity: 0, scale: 0.88}}
        animate={
          reducedMotion
            ? {opacity: 0.45}
            : {opacity: [0, 0.5, 0.42], scale: [0.88, 1.03, 1]}
        }
        transition={{duration: reducedMotion ? 0.1 : 1.8, ease: [0.16, 1, 0.3, 1]}}
        className="pointer-events-none absolute translate-x-24 translate-y-20 h-64 w-64 rounded-full blur-3xl will-change-transform"
        style={{
          background:
            'radial-gradient(circle, rgba(255, 155, 194, 0.32) 0%, transparent 72%)',
        }}
      />

      {/* Frosted Glassmorphic Preloader Section Card */}
      <motion.div
        data-testid="preloader-card"
        initial={reducedMotion ? {opacity: 1, scale: 1} : {scale: 0.92, y: 10, opacity: 0}}
        animate={{scale: 1, y: 0, opacity: 1}}
        transition={{duration: reducedMotion ? 0.1 : 0.42, ease: [0.16, 1, 0.3, 1]}}
        className="relative rounded-[28px] px-10 py-9 flex flex-col items-center gap-4 overflow-hidden min-w-[280px]"
        style={{
          background:
            'linear-gradient(135deg, rgba(255, 255, 255, 0.62) 0%, rgba(255, 255, 255, 0.28) 52%, rgba(255, 255, 255, 0.44) 100%)',
          backdropFilter: 'blur(24px) saturate(145%)',
          WebkitBackdropFilter: 'blur(24px) saturate(145%)',
          border: '1px solid rgba(255, 255, 255, 0.78)',
          boxShadow:
            '0 24px 48px -12px rgba(68, 72, 108, 0.16), 0 8px 20px -6px rgba(68, 72, 108, 0.08), inset 0 1.5px 1px rgba(255, 255, 255, 0.92), inset 1.5px 0 1px rgba(255, 255, 255, 0.68), inset 0 -1.5px 3px rgba(145, 152, 185, 0.18)',
        }}
      >
        {/* Subtle static top-left surface frost highlight */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 rounded-[28px]"
          style={{
            background:
              'linear-gradient(135deg, rgba(255, 255, 255, 0.38) 0%, rgba(255, 255, 255, 0.06) 44%, transparent 68%)',
          }}
        />

        {/* Broad, softly feathered glass reflection sweep (top-left -> bottom-right) */}
        {!reducedMotion && (
          <motion.div
            data-testid="preloader-section-shine"
            aria-hidden="true"
            initial={{x: '-85%', y: '-85%', opacity: 0}}
            animate={{
              x: ['-85%', '85%'],
              y: ['-85%', '85%'],
              opacity: [0, 1, 1, 0],
            }}
            transition={{
              delay: 0.45,
              duration: 2.05,
              times: [0, 0.14, 0.86, 1],
              ease: [0.37, 0, 0.63, 1],
            }}
            className="pointer-events-none absolute -inset-[45%] z-30 will-change-transform"
            style={{
              filter: 'blur(8px)',
              background:
                'linear-gradient(135deg, transparent 14%, rgba(255, 255, 255, 0.07) 26%, rgba(255, 255, 255, 0.30) 39%, rgba(255, 255, 255, 0.54) 47%, rgba(255, 255, 255, 0.28) 54%, rgba(255, 255, 255, 0.08) 60%, rgba(255, 255, 255, 0.24) 66%, rgba(255, 255, 255, 0.06) 73%, transparent 84%)',
            }}
          />
        )}

        {/* Frosted Glass Emblem Tile */}
        <motion.div
          initial={reducedMotion ? {scale: 1, opacity: 1} : {scale: 0.84, opacity: 0}}
          animate={{scale: 1, opacity: 1}}
          transition={{duration: reducedMotion ? 0.1 : 0.38, ease: [0.16, 1, 0.3, 1]}}
          className="relative h-16 w-16 rounded-[18px] flex items-center justify-center z-10"
          style={{
            background:
              'linear-gradient(145deg, rgba(255, 255, 255, 0.72) 0%, rgba(255, 255, 255, 0.34) 100%)',
            backdropFilter: 'blur(12px)',
            WebkitBackdropFilter: 'blur(12px)',
            border: '1px solid rgba(255, 255, 255, 0.86)',
            boxShadow:
              '0 10px 22px -6px rgba(68, 72, 108, 0.12), inset 0 1px 1px rgba(255, 255, 255, 0.95)',
          }}
        >
          <svg
            width={56}
            height={56}
            viewBox="0 0 64 64"
            fill="none"
            className="relative z-10"
            aria-hidden="true"
          >
            {/* Primary open C-arc draws cleanly using pathLength */}
            <motion.path
              d="M 45.93 22.25 A 17 17 0 1 1 23.85 17.08"
              stroke="var(--accent)"
              strokeWidth="5.5"
              strokeLinecap="round"
              initial={reducedMotion ? {pathLength: 1, opacity: 1} : {pathLength: 0, opacity: 0.25}}
              animate={{pathLength: 1, opacity: 1}}
              transition={{
                delay: reducedMotion ? 0 : 0.08,
                duration: reducedMotion ? 0.05 : 0.42,
                ease: [0.22, 1, 0.36, 1],
              }}
            />

            {/* Central core dot */}
            <motion.circle
              cx="32"
              cy="32"
              r="7.5"
              fill="var(--accent)"
              style={{transformOrigin: '32px 32px'}}
              initial={reducedMotion ? {scale: 1, opacity: 1} : {scale: 0.2, opacity: 0}}
              animate={{scale: 1, opacity: 1}}
              transition={{
                delay: reducedMotion ? 0 : 0.22,
                duration: reducedMotion ? 0.05 : 0.28,
                ease: [0.16, 1, 0.3, 1],
              }}
            />

            {/* Coral accent node */}
            <motion.circle
              cx="42"
              cy="22"
              r="3"
              fill="#FF9BC2"
              style={{transformOrigin: '42px 22px'}}
              initial={reducedMotion ? {scale: 1, opacity: 1} : {scale: 0, opacity: 0}}
              animate={{scale: 1, opacity: 1}}
              transition={{
                delay: reducedMotion ? 0 : 0.32,
                duration: reducedMotion ? 0.05 : 0.24,
                ease: [0.16, 1, 0.3, 1],
              }}
            />
          </svg>
        </motion.div>

        {/* Wordmark & Tagline */}
        <div className="relative z-10 flex flex-col items-center gap-1 text-center">
          <motion.div
            initial={reducedMotion ? {opacity: 1, y: 0} : {opacity: 0, y: 6}}
            animate={{opacity: 1, y: 0}}
            transition={{
              delay: reducedMotion ? 0 : 0.16,
              duration: reducedMotion ? 0.05 : 0.3,
              ease: [0.16, 1, 0.3, 1],
            }}
            className="font-display text-xl font-bold tracking-tight text-[var(--text-primary)]"
          >
            CREOVA
          </motion.div>
          <motion.div
            initial={reducedMotion ? {opacity: 1, y: 0} : {opacity: 0, y: 4}}
            animate={{opacity: 1, y: 0}}
            transition={{
              delay: reducedMotion ? 0 : 0.24,
              duration: reducedMotion ? 0.05 : 0.28,
              ease: [0.16, 1, 0.3, 1],
            }}
            className="text-xs text-[var(--text-secondary)]"
          >
            Create beyond imagination.
          </motion.div>
        </div>

        {/* Frosted glass progress track */}
        <div
          aria-hidden="true"
          className="relative z-10 h-1.5 w-36 rounded-full overflow-hidden mt-0.5"
          style={{
            background: 'rgba(255, 255, 255, 0.36)',
            border: '1px solid rgba(255, 255, 255, 0.62)',
            boxShadow: 'inset 0 1px 2px rgba(68, 72, 108, 0.12)',
          }}
        >
          <motion.div
            initial={reducedMotion ? {scaleX: 1} : {scaleX: 0}}
            animate={{scaleX: 1}}
            transition={{
              duration: reducedMotion ? 0.08 : 2.45,
              ease: [0.37, 0, 0.63, 1],
            }}
            className="h-full w-full origin-left rounded-full will-change-transform"
            style={{
              background: 'linear-gradient(90deg, var(--accent) 0%, #FF9BC2 100%)',
            }}
          />
        </div>
      </motion.div>
    </motion.div>
  );
};
