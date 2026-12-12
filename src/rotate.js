/**
 * Round-robin category rotation:
 *   battery -> charger -> bms -> balancer -> battery -> ...
 * Inside the chosen category, pick the product that was posted longest ago
 * (never-posted products win), so the whole catalogue rotates evenly.
 */
export function pickNext(products, state, categoryOrder) {
  const lastIdx = state.lastCategory ? categoryOrder.indexOf(state.lastCategory) : -1;

  for (let step = 1; step <= categoryOrder.length; step++) {
    const key = categoryOrder[(lastIdx + step) % categoryOrder.length];
    const candidates = products.filter((p) => p.categoryKey === key);
    if (!candidates.length) continue;

    candidates.sort((a, b) =>
      (state.posted[a.id] || "0").localeCompare(state.posted[b.id] || "0")
    );
    return candidates[0];
  }
  return null;
}
