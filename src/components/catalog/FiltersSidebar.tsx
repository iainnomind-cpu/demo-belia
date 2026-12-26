import { useState } from 'react';

interface FiltersSidebarProps {
  brands: string[];
  currentFilters: {
    brand?: string;
    minPrice?: number;
    maxPrice?: number;
  };
  onFilterChange: (filters: { brand?: string; minPrice?: number; maxPrice?: number }) => void;
}

/** FiltersSidebar — Brand and price filters. The page decides where it goes: side column or mobile panel. */
export function FiltersSidebar({ brands, currentFilters, onFilterChange }: FiltersSidebarProps) {
  const [minPriceStr, setMinPriceStr] = useState(currentFilters.minPrice?.toString() ?? '');
  const [maxPriceStr, setMaxPriceStr] = useState(currentFilters.maxPrice?.toString() ?? '');

  const hasActiveFilters = !!(currentFilters.brand || currentFilters.minPrice || currentFilters.maxPrice);

  const handleBrandChange = (brand: string) => {
    onFilterChange({
      ...currentFilters,
      brand: currentFilters.brand === brand ? undefined : brand,
    });
  };

  const handlePriceApply = (e: React.FormEvent) => {
    e.preventDefault();
    onFilterChange({
      ...currentFilters,
      minPrice: minPriceStr ? parseFloat(minPriceStr) : undefined,
      maxPrice: maxPriceStr ? parseFloat(maxPriceStr) : undefined,
    });
  };

  const handleClearAll = () => {
    setMinPriceStr('');
    setMaxPriceStr('');
    // Only brand and price are cleared: the category (or search) being viewed stays
    onFilterChange({ ...currentFilters, brand: undefined, minPrice: undefined, maxPrice: undefined });
  };

  const priceInput = (label: string, placeholder: string, value: string, onChange: (value: string) => void) => (
    <div className="relative flex-1 min-w-0">
      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-text-meta" aria-hidden="true">$</span>
      <input
        type="number"
        min="0"
        inputMode="decimal"
        aria-label={label}
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="field !pl-7 !pr-2"
      />
    </div>
  );

  return (
    <div className="space-y-7">
      {hasActiveFilters && (
        <button onClick={handleClearAll} className="btn-secondary w-full">Limpiar todo</button>
      )}

      {brands.length > 0 && (
        <fieldset>
          <legend className="text-sm font-semibold text-belia-charcoal mb-2">Marca</legend>
          <div className="max-h-[340px] overflow-y-auto -ml-2 pr-1">
            {brands.map((brand) => {
              const selected = currentFilters.brand === brand;
              return (
                <label
                  key={brand}
                  className={`flex items-center gap-3 min-h-[40px] px-2 rounded-lg cursor-pointer text-sm transition-colors ${
                    selected ? 'bg-belia-blush font-semibold text-belia-charcoal' : 'text-text-secondary hover:bg-surface-container-low'
                  }`}
                >
                  <input type="checkbox" className="check" checked={selected} onChange={() => handleBrandChange(brand)} />
                  {brand}
                </label>
              );
            })}
          </div>
        </fieldset>
      )}

      <form onSubmit={handlePriceApply}>
        <fieldset>
          <legend className="text-sm font-semibold text-belia-charcoal mb-3">Precio (MXN)</legend>
          <div className="flex items-center gap-2">
            {priceInput('Precio mínimo', 'Mín', minPriceStr, setMinPriceStr)}
            <span className="text-text-meta" aria-hidden="true">–</span>
            {priceInput('Precio máximo', 'Máx', maxPriceStr, setMaxPriceStr)}
          </div>
          <button type="submit" className="btn-secondary w-full mt-3">Aplicar</button>
        </fieldset>
      </form>
    </div>
  );
}
