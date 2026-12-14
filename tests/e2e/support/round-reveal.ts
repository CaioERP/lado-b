import type { Page } from '@playwright/test';

/**
 * The round reveal ("virar o disco") starts only once most of the flip cards are on screen,
 * so tests scroll them into view right after opening a round page. The server always renders
 * the face-down cards for a revealed round, so their presence is known right after `goto`.
 * No-op on blind rounds (no cards).
 */
export async function scrollRevealIntoView(page: Page): Promise<void> {
  // After a client-side navigation the URL changes before the round page renders.
  await page
    .getByTestId('round-reveal')
    .or(page.getByTestId('blind-round-progress'))
    .first()
    .waitFor({ state: 'attached', timeout: 10_000 })
    .catch(() => undefined);
  const cards = page.getByTestId('round-reveal-cards');
  if ((await cards.count()) > 0) {
    await cards.scrollIntoViewIfNeeded().catch(() => undefined);
  }
}
