/**
 * Splits the solution of an Under the Sea Expert puzzle around the two sales of a relic for coins. The shipped solution
 * may sell each relic at once; playing `beforeSales` first puts both in the hero's bag. `last` is the final step.
 */
export function splitRelicSales(puzzle) {
  const paysCoins = (step) => {
    const entity = puzzle.puzzleEntities.find((e) => e.id === step.entityId);
    return entity?.reward === 'doubloon' && !entity.isPreset && !entity.requires.includes('blowfish');
  };
  const others = puzzle.solution.filter((step) => !paysCoins(step));
  return { beforeSales: others.slice(0, -1), sales: puzzle.solution.filter(paysCoins), last: others.at(-1) };
}
