import { act, fireEvent, screen } from '@testing-library/react';
import LEVEL_REGISTRY from '../../src/levels/index.ts';

const click = async (testId) => { await act(async () => { fireEvent.click(screen.getByTestId(testId)); }); };

/** Chooses a level in the open level menu, in its legacy sub-menu if that is where it is. */
export async function chooseLevel(levelId) {
  if (!screen.queryByTestId(`single-level-card-${levelId}`)) await click('single-level-legacy-toggle');
  await click(`single-level-card-${levelId}`);
}

export const shownLevels = () => screen.queryAllByTestId(/^single-level-card-/)
  .map((card) => card.dataset.testid.replace('single-level-card-', ''))
  .filter((id) => id in LEVEL_REGISTRY);
