// "1, 5, 8-12" to [1, 5, 8, 9, 10, 11, 12]. Numbers that are not in the Excel are returned separately.
export function parseNumbers(text, known) {
  const [found, unknown] = [new Set(), new Set()];
  for (const [, from, to] of String(text).matchAll(/(\d+)(?:\s*(?:-|–|to)\s*(\d+))?/gi)) {
    const [a, b] = [Number(from), Number(to || from)];
    if (b < a || b - a > 5000) { [a, b].forEach(n => (known.has(n) ? found : unknown).add(n)); continue; }
    for (let n = a; n <= b; n++) (known.has(n) ? found : unknown).add(n);
  }
  return { found, unknown: [...unknown] };
}

export function formatNumbers(numbers) {
  const list = [...numbers].sort((a, b) => a - b);
  const parts = [];
  for (let i = 0; i < list.length; i++) {
    let end = i;
    while (list[end + 1] === list[end] + 1) end++;
    if (end - i >= 2) { parts.push(`${list[i]}-${list[end]}`); i = end; } else parts.push(list[i]);
  }
  return parts.join(', ');
}
