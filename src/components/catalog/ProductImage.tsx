import { useState } from 'react';
import { optimizedImageUrl, type ImageWidth } from '../../lib/images';

interface ProductImageProps {
  src: string | null | undefined;
  alt: string;
  /** Width to ask for, about twice the size shown on screen */
  width: ImageWidth;
  className?: string;
  style?: React.CSSProperties;
  loading?: 'lazy' | 'eager';
}

/**
 * Product photo: first the reduced copy kept by the hosting; if that fails, the original
 * file (Dropbox); if that fails too, an icon instead of a broken image.
 */
function Photo({ src, alt, width, className, style, loading }: ProductImageProps & { src: string }) {
  const sources = [...new Set([optimizedImageUrl(src, width), src])];
  const [attempt, setAttempt] = useState(0);

  if (attempt >= sources.length) return <NoPhoto alt={alt} className={className} style={style} />;
  return (
    <img
      src={sources[attempt]}
      alt={alt}
      className={className}
      style={style}
      loading={loading}
      onError={() => setAttempt(attempt + 1)}
    />
  );
}

function NoPhoto({ alt, className, style }: Pick<ProductImageProps, 'alt' | 'className' | 'style'>) {
  return (
    <span role="img" aria-label={alt} className={`flex items-center justify-center text-text-meta/50 ${className ?? ''}`} style={style}>
      <span className="material-symbols-outlined" aria-hidden="true">image</span>
    </span>
  );
}

export function ProductImage({ src, ...props }: ProductImageProps) {
  // key: a different photo starts again from the reduced copy
  return src ? <Photo key={src} src={src} {...props} /> : <NoPhoto {...props} />;
}
