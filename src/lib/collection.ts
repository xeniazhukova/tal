import type { Product } from './catalog.ts';

export interface CollectionFilters {
  query: string;
  availability: string[];
  minPrice: number | null;
  maxPrice: number | null;
  sort: string;
}

const normalize = (text: string) => text.toLocaleLowerCase('ru').replaceAll('ё', 'е');

export function filterCollection(products: Product[], filters: CollectionFilters): Product[] {
  const words = normalize(filters.query).trim().split(/\s+/).filter(Boolean);
  const filtered = products.filter((product) => {
    const category = ['Моносерьга', 'Клипса'].includes(product.category) ? `${product.category} Серьги` : product.category;
    const text = normalize(`${category} ${product.name} ${product.color} ${product.description} ${product.materials}`);
    const available = product.variants.some((variant) => variant.available);
    return words.every((word) => text.includes(word))
      && (!filters.availability.length || filters.availability.includes(available ? 'in' : 'out'))
      && (filters.minPrice === null || product.price >= filters.minPrice)
      && (filters.maxPrice === null || product.price <= filters.maxPrice);
  });
  return filtered.sort((a, b) => {
    if (filters.sort === 'price-asc') return a.price - b.price;
    if (filters.sort === 'price-desc') return b.price - a.price;
    if (filters.sort === 'name-asc') return a.name.localeCompare(b.name, 'ru');
    if (filters.sort === 'name-desc') return b.name.localeCompare(a.name, 'ru');
    return a.order - b.order || a.id.localeCompare(b.id);
  });
}
