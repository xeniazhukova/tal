interface Category {
  slug: string;
  name: string;
  productCategories: string[];
  description: string;
}

export const categories: Category[] = [
  {
    slug: 'rings',
    name: 'Кольца',
    productCategories: ['Кольцо'],
    description: 'Кольца с эмалью, рельефом и гранёными вставками. Выберите форму, цвет и размер в каталоге Таль.',
  },
  {
    slug: 'earrings',
    name: 'Серьги',
    productCategories: ['Серьги', 'Моносерьга', 'Клипса'],
    description: 'Серьги-кольца, серьги с подвесками, моносерьги и клипсы в личном отборе Таль. Геометрия, цвет и сочетания оттенков металла.',
  },
  {
    slug: 'bracelets',
    name: 'Браслеты',
    productCategories: ['Браслет'],
    description: 'Узкие и широкие рифлёные браслеты в каталоге Таль. Рассмотрите фактуру, размеры и фотографии украшений на руке.',
  },
];
