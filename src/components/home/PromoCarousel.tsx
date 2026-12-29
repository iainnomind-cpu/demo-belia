import { useEffect, useState } from 'react';
import { motion, AnimatePresence, useReducedMotion, type Variants } from 'framer-motion';
import type { CarouselSlide } from '../../hooks/useSiteContent';
import { Icon } from '../ui/Icon';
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
  const withText = (s: CarouselSlide) => !!(s.title || s.subtitle || s.cta_text);
  const hasText = withText(current);
  // Image-only banners are shown whole (3:1, the size recommended in the admin): they carry their own
  // text. With text from the admin on top, phones need a taller banner.
  const ratio = valid.some(withText) ? 'aspect-[4/3] sm:aspect-[21/9] lg:aspect-[3/1]' : 'aspect-[3/1]';

  const arrow = 'btn-icon border border-outline bg-white';

  return (
    <section className="container-belia pt-10 md:pt-14" aria-roledescription="carrusel" aria-label="Promociones">
      <div className={`relative overflow-hidden rounded-xl md:rounded-2xl bg-belia-cream ${ratio}`}>
        <AnimatePresence initial={false} custom={direction}>
          <motion.div
            key={index}
            custom={direction}
            variants={slideVariants}
            initial="enter"
            animate="center"
            exit="exit"
            transition={{ duration: 0.6, ease: [0.32, 0.72, 0, 1] }}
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
                <div className="absolute inset-0 bg-gradient-to-r from-black/70 via-black/45 to-black/10" />
                <div className="on-dark absolute inset-0 flex items-end sm:items-center p-5 sm:p-10 lg:p-14">
                  <div className="max-w-xl text-white">
                    {current.title && <h2 className="text-title-lg font-bold line-clamp-2 sm:line-clamp-3">{current.title}</h2>}
                    {current.subtitle && <p className="mt-2 text-sm sm:text-base text-white/90 leading-relaxed line-clamp-2 sm:line-clamp-3">{current.subtitle}</p>}
                    {current.cta_text && (
                      <SmartLink to={current.cta_url || '/categoria/todos'} className="btn-primary mt-4 sm:mt-6">
                        {current.cta_text}
                        <Icon name="arrow_forward" className="text-[1.125rem]" />
                      </SmartLink>
                    )}
                  </div>
                </div>
              </>
            )}

            {/* Image-only slide: the whole banner is the link */}
            {!hasText && current.cta_url && (
              <SmartLink to={current.cta_url} className="absolute inset-0">
                <span className="sr-only">Ver promoción</span>
              </SmartLink>
            )}
          </motion.div>
        </AnimatePresence>
      </div>

      {/* Controls under the banner, so they never cover it */}
      {count > 1 && (
        <div className="mt-3 flex items-center justify-between gap-4">
          <div className="flex items-center">
            {valid.map((_, i) => (
              <button
                key={i}
                onClick={() => setSlide((s) => ({ index: i, step: i < s.index ? -1 : 1 }))}
                aria-label={`Ir a la promoción ${i + 1}`}
                aria-current={i === index}
                className="flex items-center h-11 px-1 group"
              >
                <span className={`block h-1 rounded-full transition-all duration-300 ${i === index ? 'w-10 bg-belia-red' : 'w-6 bg-outline group-hover:bg-belia-charcoal'}`} />
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2">
            <button onClick={() => setPaused(!paused)} aria-label={paused ? 'Reanudar el carrusel' : 'Pausar el carrusel'} className="btn-icon">
              <Icon name={paused ? 'play_arrow' : 'pause'} className="text-[1.375rem]" />
            </button>
            <button onClick={() => go(-1)} aria-label="Anterior" className={arrow}><Icon name="chevron_left" className="text-[1.375rem]" /></button>
            <button onClick={() => go(1)} aria-label="Siguiente" className={arrow}><Icon name="chevron_right" className="text-[1.375rem]" /></button>
          </div>
        </div>
      )}
    </section>
  );
}
