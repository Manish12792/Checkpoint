const priority = [
  'PS5', 'PS4', 'Xbox Series X|S', 'PC', 'Nintendo Switch 2', 'Nintendo Switch',
  'Xbox One', 'PS3', 'Xbox 360', 'PS2', 'PS1'
];

const ranks = new Map(priority.map((name, index) => [name, index]));
const canonical = new Map(priority.map(name => [name.toLowerCase(), name]));

function shortName(name) {
  if (/^(?:pc(?: \(microsoft windows\))?|(?:microsoft )?windows)$/i.test(name)) return 'PC';
  if (/^xbox series [xs](?:\s*[/|&]\s*[xs])?$/i.test(name)) return 'Xbox Series X|S';
  const ps = name.match(/^(?:playstation|ps)\s*([1-5])$/i);
  if (ps) return 'PS' + ps[1];
  return canonical.get(name.toLowerCase()) ?? name;
}

// Normalize before ranking so aliases never take up multiple hero slots.
export function normalizePlatforms(platforms = []) {
  const names = new Map();
  for (const value of platforms) {
    if (typeof value !== 'string' || !value.trim()) continue;
    const name = shortName(value.trim().replace(/\s+/g, ' '));
    const key = name.toLowerCase();
    if (!names.has(key)) names.set(key, name);
  }
  const rank = name => ranks.get(name) ?? priority.length;
  return [...names.values()].sort((a, b) => rank(a) - rank(b));
}
