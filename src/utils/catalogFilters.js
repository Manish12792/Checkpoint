export const YEARS = [
  ['', 'All Years'],
  ...Array.from({ length: new Date().getFullYear() - 2022 }, (_, i) => {
    const year = new Date().getFullYear() - i;
    return [year + '-01-01,' + year + '-12-31', year];
  }),
  ['2020-01-01,2022-12-31', '2020 - 2022'],
  ['2010-01-01,2019-12-31', '2010 - 2019'],
  ['1980-01-01,2009-12-31', 'Before 2010'],
];

export const SORTS = [
  ['-added', 'Popularity'], ['-rating', 'Top rated'], ['rating', 'Lowest rated'],
  ['-released', 'Newest'], ['released', 'Oldest'], ['name', 'Title A-Z'],
  ['-name', 'Title Z-A'], ['-metacritic', 'Metacritic'],
];
