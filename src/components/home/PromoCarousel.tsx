import { useEffect, useState } from 'react';
import { motion, AnimatePresence, useReducedMotion, type Variants } from 'framer-motion';
import type { CarouselSlide } from '../../hooks/useSiteContent';
import { SmartLink } from './SmartLink';

const AUTOPLAY_MS = 5000;

/** The new slide pushes the old one out. direction: 1 = forward, -1 = back, 0 = only fade (reduced motion) */
const slideVariants: Variants = {
  enter: (direction: number) => (direction ? { x: `${direction * 100}%` } : { opacity: 0 }),
  center: { x: 0, opacity: 1 },
  exit: (direction: number) => (direction ? { x: `${direction * -100}%` } : { opacity: 0 }),
};

/**
 * PromoCarousel — Promotional slides edited in /admin/content (home_carousel).
 * Advances by itself, also with the mouse on top (the banner fills the screen, so pausing
 * on hover looked broken); the pause button stops it.
 * Renders nothing when there are no slides with an image.
 */
export function PromoCarousel({ slides }: { slides: CarouselSlide[] }) {
  const valid = slides.filter((s) => s.image_url);
  const count = valid.length;
  const [{ index, step }, setSlide] = useState({ index: 0, step: 1 });
  const [paused, setPaused] = useState(false);
  const reducedMotion = useReducedMotion();
  const direction = reducedMotion ? 0 : step;

  // Depends on index: after changing by hand, the new slide also gets its full time
  useEffect(() => {
    if (count < 2 || paused) return;
    const t = setTimeout(() => setSlide((s) => ({ index: (s.index + 1) % count, step: 1 })), AUTOPLAY_MS);
    return () => clearTimeout(t);
  }, [count, paused, index]);

  // Load the next photo beforehand, so it does not slide in blank
  const nextImage = count > 1 ? valid[(index + 1) % count].image_url : undefined;
  useEffect(() => {
    if (nextImage) new Image().src = nextImage;
  }, [nextImage]);

  if (count === 0) return null;

  const current = valid[Math.min(index, count - 1)];
  const go = (delta: 1 | -1) => setSlide((s) => ({ index: (s.index + delta + count) % count, step: delta }));
  const hasText = !!(current.title || current.subtitle || current.cta_text);

  return (
    <section className="py-10 md:py-12 bg-white" aria-roledescription="carrusel" aria-label="Promociones">
      <div className="container-belia">
        <div
          className="relative overflow-hidden rounded-3xl border border-divider bg-belia-cream shadow-belia-md aspect-[4/3] sm:aspect-[21/9] lg:aspect-[3/1]"
        >
          <AnimatePresence initial={false} custom={direction}>
            <motion.div
              key={index}
              custom={direction}
              variants={slideVariants}
              initial="enter"
              animate="center"
              exit="exit"
              transition={{ duration: 0.8, ease: [0.32, 0.72, 0, 1] }}
              className="absolute inset-0"
            >
              <img
                src={current.image_url}
                alt={current.title || 'Promoción Belia'}
                className="w-full h-full object-cover"
                loading="lazy"
              />

              {hasText && (
                <>
                  <div className="absolute inset-0 bg-gradient-to-r from-black/65 via-black/30 to-transparent" />
                  <div className="absolute inset-0 flex items-end sm:items-center">
                    <div className="p-6 pb-12 sm:py-10 sm:pl-20 sm:pr-10 lg:pl-24 max-w-2xl text-white">
                      {current.title && (
                        <h2 className="text-2xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight leading-[1.05] mb-3">
                          {current.title}
                        </h2>
                      )}
                      {current.subtitle && (
                        <p className="text-sm sm:text-lg text-white/85 leading-relaxed mb-5 line-clamp-3">
                          {current.subtitle}
                        </p>
                      )}
                      {current.cta_text && (
                        <SmartLink
                          to={current.cta_url || '/categoria/todos'}
                          className="inline-flex items-center gap-2 bg-white text-belia-charcoal px-5 py-2.5 rounded-xl font-bold text-sm hover:bg-belia-red hover:text-white transition-colors shadow-belia-sm"
                        >
                          {current.cta_text}
                          <span className="material-symbols-outlined text-[18px]">arrow_forward</span>
                        </SmartLink>
                      )}
                    </div>
                  </div>
                </>
              )}

              {/* Image-only slide: the whole banner is the link */}
              {!hasText && current.cta_url && (
                <SmartLink to={current.cta_url} className="absolute inset-0" >
                  <span className="sr-only">Ver promoción</span>
                </SmartLink>
              )}
            </motion.div>
          </AnimatePresence>

          {count > 1 && (
            <>
              <button
                onClick={() => go(-1)}
                aria-label="Anterior"
                className="absolute left-3 top-1/2 -translate-y-1/2 z-10 w-10 h-10 rounded-full bg-white/85 backdrop-blur text-belia-charcoal hidden sm:flex items-center justify-center hover:bg-white shadow-belia-sm"
              >
                <span className="material-symbols-outlined">chevron_left</span>
              </button>
              <button
                onClick={() => go(1)}
                aria-label="Siguiente"
                className="absolute right-3 top-1/2 -translate-y-1/2 z-10 w-10 h-10 rounded-full bg-white/85 backdrop-blur text-belia-charcoal hidden sm:flex items-center justify-center hover:bg-white shadow-belia-sm"
              >
                <span className="material-symbols-outlined">chevron_right</span>
              </button>
              <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-10 flex items-center gap-2 rounded-full bg-black/35 backdrop-blur py-1 pl-1.5 pr-3">
                <button
                  onClick={() => setPaused(!paused)}
                  aria-label={paused ? 'Reanudar el carrusel' : 'Pausar el carrusel'}
                  className="w-6 h-6 rounded-full text-white flex items-center justify-center hover:bg-white/20"
                >
                  <span className="material-symbols-outlined text-[16px]">{paused ? 'play_arrow' : 'pause'}</span>
                </button>
                {valid.map((_, i) => (
                  <button
                    key={i}
                    onClick={() => setSlide((s) => ({ index: i, step: i < s.index ? -1 : 1 }))}
                    aria-label={`Ir a la promoción ${i + 1}`}
                    className={`h-2 rounded-full transition-all duration-300 ${i === index ? 'w-6 bg-white' : 'w-2 bg-white/55 hover:bg-white/80'}`}
                  />
                ))}
              </div>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
