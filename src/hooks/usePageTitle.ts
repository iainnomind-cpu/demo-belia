import { useEffect } from 'react';

const DEFAULT_TITLE = 'Belia | Productos de Belleza Profesional';

/** Browser tab and search results title; goes back to the store's title when leaving the page */
export function usePageTitle(title: string | null | undefined) {
  useEffect(() => {
    document.title = title ? `${title} | Belia` : DEFAULT_TITLE;
    return () => { document.title = DEFAULT_TITLE; };
  }, [title]);
}
