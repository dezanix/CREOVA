import React, {useEffect, useState} from 'react';
import {AnimatePresence, motion} from 'motion/react';
import {
  ArrowLeft,
  ArrowRight,
  Grid,
  Monitor,
  Pause,
  Play,
  RotateCcw,
  StickyNote,
  X,
} from 'lucide-react';
import type {PresentationRecord, PresentationSlide, SlideObjectAnimation} from '../types/creova';
import {getDeckDimensions} from './presentationCatalog';
import {SlideObjectRenderer} from './SlideObjectRenderer';

interface PresentationPlayerModalProps {
  deck: PresentationRecord;
  initialSlideIndex: number;
  presenterMode: boolean;
  onClose: () => void;
}

function getTransitionMotion(transition: PresentationSlide['transition']) {
  switch (transition) {
    case 'none':
      return {initial: {opacity: 1}, animate: {opacity: 1}, exit: {opacity: 1}};
    case 'slide':
    case 'push':
      return {initial: {opacity: 0, x: 72}, animate: {opacity: 1, x: 0}, exit: {opacity: 0, x: -72}};
    case 'wipe':
      return {initial: {clipPath: 'inset(0 100% 0 0)'}, animate: {clipPath: 'inset(0 0% 0 0)'}, exit: {opacity: 0}};
    case 'split':
      return {initial: {clipPath: 'inset(0 50% 0 50%)'}, animate: {clipPath: 'inset(0 0% 0 0%)'}, exit: {opacity: 0}};
    case 'reveal':
      return {initial: {opacity: 0, scale: 0.96, y: 24}, animate: {opacity: 1, scale: 1, y: 0}, exit: {opacity: 0}};
    case 'zoom':
    case 'morph':
      return {initial: {opacity: 0, scale: 0.88}, animate: {opacity: 1, scale: 1}, exit: {opacity: 0, scale: 1.06}};
    case 'fade':
    default:
      return {initial: {opacity: 0}, animate: {opacity: 1}, exit: {opacity: 0}};
  }
}

function getObjectAnimVariants(anim?: SlideObjectAnimation) {
  if (!anim || anim.effect === 'none') {
    return {initial: {opacity: 1}, animate: {opacity: 1}};
  }
  const dirOffset =
    anim.direction === 'left'
      ? {x: -60, y: 0}
      : anim.direction === 'right'
        ? {x: 60, y: 0}
        : anim.direction === 'top'
          ? {x: 0, y: -60}
          : {x: 0, y: 60};

  switch (anim.effect) {
    case 'fade-in':
      return {initial: {opacity: 0}, animate: {opacity: 1}};
    case 'fade-out':
      return {initial: {opacity: 1}, animate: {opacity: 0.15}};
    case 'fly-in':
      return {initial: {opacity: 0, ...dirOffset}, animate: {opacity: 1, x: 0, y: 0}};
    case 'fly-out':
      return {initial: {opacity: 1, x: 0, y: 0}, animate: {opacity: 0, ...dirOffset}};
    case 'zoom':
    case 'grow-shrink':
      return {initial: {opacity: 0, scale: 0.65}, animate: {opacity: 1, scale: 1}};
    case 'rotate':
      return {initial: {opacity: 0, rotate: -90, scale: 0.8}, animate: {opacity: 1, rotate: 0, scale: 1}};
    case 'float':
    case 'motion-path':
      return {initial: {opacity: 0, y: 28}, animate: {opacity: 1, y: 0}};
    default:
      return {initial: {opacity: 1}, animate: {opacity: 1}};
  }
}

export const PresentationPlayerModal: React.FC<PresentationPlayerModalProps> = ({
  deck,
  initialSlideIndex,
  presenterMode: initialPresenter,
  onClose,
}) => {
  const visibleSlides = deck.slides.filter((s) => !s.hidden);
  const slides = visibleSlides.length ? visibleSlides : deck.slides;

  const [index, setIndex] = useState(Math.min(slides.length - 1, Math.max(0, initialSlideIndex)));
  const [presenterView, setPresenterView] = useState(initialPresenter);
  const [screenBlank, setScreenBlank] = useState<'none' | 'black' | 'white'>('none');
  const [showOverview, setShowOverview] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [timerRunning, setTimerRunning] = useState(true);
  const [stageScale, setStageScale] = useState(0.8);

  const {width, height} = getDeckDimensions(deck);
  const slide = slides[index] ?? slides[0];
  const nextSlide = slides[index + 1];

  useEffect(() => {
    const update = () => {
      const maxW = presenterView ? window.innerWidth * 0.62 : window.innerWidth - 96;
      const maxH = presenterView ? window.innerHeight * 0.68 : window.innerHeight - 140;
      setStageScale(Math.min(maxW / width, maxH / height, 1.35));
    };
    update();
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, [width, height, presenterView]);

  useEffect(() => {
    if (!timerRunning) return;
    const id = window.setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, [timerRunning]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight' || e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        setScreenBlank('none');
        setIndex((i) => Math.min(slides.length - 1, i + 1));
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setScreenBlank('none');
        setIndex((i) => Math.max(0, i - 1));
      } else if (e.key === 'b' || e.key === 'B') {
        setScreenBlank((cur) => (cur === 'black' ? 'none' : 'black'));
      } else if (e.key === 'w' || e.key === 'W') {
        setScreenBlank((cur) => (cur === 'white' ? 'none' : 'white'));
      } else if (e.key === 'g' || e.key === 'G') {
        setShowOverview((v) => !v);
      } else if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, slides.length]);

  const mins = String(Math.floor(elapsedSec / 60)).padStart(2, '0');
  const secs = String(elapsedSec % 60).padStart(2, '0');
  const tMotion = getTransitionMotion(slide.transition);

  const renderSlideFrame = (target: PresentationSlide, scaleFactor: number, interactiveMedia: boolean) => (
    <div
      className="relative overflow-hidden rounded-2xl shadow-2xl"
      style={{width: width * scaleFactor, height: height * scaleFactor}}
    >
      <div
        style={{
          width,
          height,
          transform: `scale(${scaleFactor})`,
          transformOrigin: 'top left',
          backgroundColor: target.background || '#EEF0F5',
          backgroundImage: target.backgroundImage
            ? `url(${target.backgroundImage})`
            : target.backgroundGradient,
          backgroundSize: 'cover',
          backgroundPosition: 'center',
        }}
        className="relative"
      >
        {[...(target.elements ?? [])]
          .sort((a, b) => a.zIndex - b.zIndex)
          .map((el) => {
            const anim = getObjectAnimVariants(el.animation);
            const dur = (el.animation?.durationMs ?? 450) / 1000;
            const delay = (el.animation?.delayMs ?? 0) / 1000;
            return (
              <motion.div
                key={el.id}
                initial={interactiveMedia ? anim.initial : false}
                animate={anim.animate}
                transition={{duration: dur, delay}}
                style={{
                  position: 'absolute',
                  left: el.x,
                  top: el.y,
                  width: el.w,
                  height: el.h,
                  rotate: el.rotation || 0,
                  opacity: el.opacity ?? 1,
                  zIndex: el.zIndex,
                }}
              >
                <SlideObjectRenderer element={el} isPreview={interactiveMedia} />
              </motion.div>
            );
          })}
      </div>
    </div>
  );

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950 text-white flex flex-col justify-between p-4"
      role="dialog"
      aria-label="Fullscreen presentation mode"
    >
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 text-xs text-slate-300">
          <span className="font-semibold text-white">{deck.name}</span>
          <span>·</span>
          <span className="font-mono-tabular">
            Slide {index + 1} / {slides.length}
          </span>
          {presenterView && (
            <>
              <span>·</span>
              <span className="font-mono-tabular text-emerald-400">
                {mins}:{secs}
              </span>
              <button
                type="button"
                onClick={() => setTimerRunning((v) => !v)}
                className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] hover:bg-white/20 cursor-pointer"
                title="Pause / Resume Timer"
              >
                {timerRunning ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
              </button>
              <button
                type="button"
                onClick={() => setElapsedSec(0)}
                className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] hover:bg-white/20 cursor-pointer"
                title="Reset Timer"
              >
                <RotateCcw className="h-3 w-3" />
              </button>
            </>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowOverview((v) => !v)}
            className="rounded-xl bg-white/10 hover:bg-white/20 px-3 py-1.5 text-xs flex items-center gap-1.5 cursor-pointer"
          >
            <Grid className="h-3.5 w-3.5" />
            <span>Overview (G)</span>
          </button>
          <button
            type="button"
            onClick={() => setScreenBlank((c) => (c === 'black' ? 'none' : 'black'))}
            className={`rounded-xl px-3 py-1.5 text-xs cursor-pointer ${
              screenBlank === 'black' ? 'bg-indigo-500 text-white' : 'bg-white/10 hover:bg-white/20'
            }`}
          >
            Black (B)
          </button>
          <button
            type="button"
            onClick={() => setScreenBlank((c) => (c === 'white' ? 'none' : 'white'))}
            className={`rounded-xl px-3 py-1.5 text-xs cursor-pointer ${
              screenBlank === 'white' ? 'bg-white text-slate-900 font-semibold' : 'bg-white/10 hover:bg-white/20'
            }`}
          >
            White (W)
          </button>
          <button
            type="button"
            onClick={() => setPresenterView((v) => !v)}
            className={`rounded-xl px-3 py-1.5 text-xs flex items-center gap-1.5 cursor-pointer ${
              presenterView ? 'bg-indigo-500 text-white' : 'bg-white/10 hover:bg-white/20'
            }`}
          >
            <Monitor className="h-3.5 w-3.5" />
            <span>Presenter View</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl bg-white/10 hover:bg-white/20 p-2 cursor-pointer"
            aria-label="Exit presentation"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Main Stage or Overview Grid */}
      {showOverview ? (
        <div className="flex-1 overflow-y-auto py-6 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4 max-w-6xl mx-auto w-full">
          {slides.map((s, i) => (
            <button
              key={s.id}
              type="button"
              onClick={() => {
                setIndex(i);
                setShowOverview(false);
              }}
              className={`rounded-2xl p-2 bg-slate-900 border text-left space-y-2 cursor-pointer ${
                i === index ? 'border-indigo-400 ring-2 ring-indigo-400/50' : 'border-white/10 hover:border-white/30'
              }`}
            >
              <div className="flex justify-center overflow-hidden rounded-lg">
                {renderSlideFrame(s, 0.24, false)}
              </div>
              <div className="text-xs font-semibold truncate">
                {i + 1}. {s.title}
              </div>
            </button>
          ))}
        </div>
      ) : presenterView ? (
        <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-5 items-center max-w-7xl mx-auto w-full py-3">
          <div
            className="lg:col-span-8 flex items-center justify-center cursor-pointer"
            onClick={() => setIndex((i) => Math.min(slides.length - 1, i + 1))}
          >
            <AnimatePresence mode="wait">
              <motion.div
                key={slide.id}
                initial={tMotion.initial}
                animate={tMotion.animate}
                exit={tMotion.exit}
                transition={{duration: (slide.transitionDurationMs ?? 350) / 1000}}
              >
                {renderSlideFrame(slide, stageScale, true)}
              </motion.div>
            </AnimatePresence>
          </div>
          <div className="lg:col-span-4 space-y-4 h-full flex flex-col justify-center">
            <div className="rounded-2xl bg-slate-900 border border-white/10 p-3 space-y-2">
              <div className="text-[11px] font-semibold text-slate-400">Next Slide</div>
              {nextSlide ? (
                <div className="flex justify-center overflow-hidden rounded-xl">
                  {renderSlideFrame(nextSlide, 0.28, false)}
                </div>
              ) : (
                <div className="h-32 flex items-center justify-center text-xs text-slate-500">
                  End of presentation
                </div>
              )}
            </div>
            <div className="rounded-2xl bg-slate-900 border border-white/10 p-4 space-y-2 flex-1 max-h-64 overflow-y-auto">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-indigo-300">
                <StickyNote className="h-3.5 w-3.5" />
                <span>Speaker Notes</span>
              </div>
              <p className="text-sm text-slate-200 leading-relaxed whitespace-pre-wrap">
                {slide.notes || 'No speaker notes on this slide.'}
              </p>
            </div>
          </div>
        </div>
      ) : (
        <div
          className="flex-1 flex items-center justify-center cursor-pointer"
          onClick={() => setIndex((i) => Math.min(slides.length - 1, i + 1))}
        >
          <AnimatePresence mode="wait">
            <motion.div
              key={slide.id}
              initial={tMotion.initial}
              animate={tMotion.animate}
              exit={tMotion.exit}
              transition={{duration: (slide.transitionDurationMs ?? 350) / 1000}}
            >
              {renderSlideFrame(slide, stageScale, true)}
            </motion.div>
          </AnimatePresence>
        </div>
      )}

      {/* Black/White Screen Curtains */}
      {screenBlank !== 'none' && (
        <div
          onClick={() => setScreenBlank('none')}
          className={`fixed inset-0 z-[60] flex items-center justify-center cursor-pointer ${
            screenBlank === 'black' ? 'bg-black text-slate-500' : 'bg-white text-slate-400'
          }`}
        >
          <span className="text-xs">Click or press {screenBlank.toUpperCase()} to resume</span>
        </div>
      )}

      {/* Bottom Progress & Nav */}
      <div className="space-y-2">
        <div className="h-1 w-full bg-white/10 rounded-full overflow-hidden">
          <div
            className="h-full bg-indigo-400 transition-all duration-300"
            style={{width: `${((index + 1) / Math.max(1, slides.length)) * 100}%`}}
          />
        </div>
        <div className="flex items-center justify-center gap-3">
          <button
            type="button"
            disabled={index === 0}
            onClick={() => setIndex((i) => Math.max(0, i - 1))}
            className="rounded-xl bg-white/10 hover:bg-white/20 disabled:opacity-40 px-4 py-1.5 text-xs flex items-center gap-1.5 cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Previous</span>
          </button>
          <button
            type="button"
            disabled={index === slides.length - 1}
            onClick={() => setIndex((i) => Math.min(slides.length - 1, i + 1))}
            className="rounded-xl bg-white/10 hover:bg-white/20 disabled:opacity-40 px-4 py-1.5 text-xs flex items-center gap-1.5 cursor-pointer"
          >
            <span>Next</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};
