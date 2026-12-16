import type { Page } from '@playwright/test';

export interface ScrollRevealOptions {
  /**
   * When true, skips an in-progress reveal animation via the "Virar tudo" / "Flip all"
   * button so tests that aren't specifically asserting the flip choreography don't wait
   * for the full multi-second sequence.
   */
  skip?: boolean;
}

/**
 * The round reveal ("virar o disco") starts only once most of the flip cards are on screen,
 * so tests scroll them into view right after opening a round page. The server always renders
 * the face-down cards for a revealed round, so their presence is known right after `goto`.
 * No-op on blind rounds (no cards).
 */
export async function scrollRevealIntoView(
  page: Page,
  options?: ScrollRevealOptions,
): Promise<void> {
  // After a client-side navigation the URL changes before the round page renders.
  await page
    .getByTestId('round-reveal')
    .or(page.getByTestId('blind-round-progress'))
    .first()
    .waitFor({ state: 'attached', timeout: 10_000 })
    .catch(() => undefined);

  const reveal = page.getByTestId('round-reveal');
  if ((await reveal.count()) === 0) {
    return;
  }

  const cards = page.getByTestId('round-reveal-cards');
  if ((await cards.count()) > 0) {
    await cards.scrollIntoViewIfNeeded().catch(() => undefined);
  }

  if (!options?.skip) {
    return;
  }

  // Wait briefly for hydration to settle into either 'static', 'animating', or 'ready'.
  const skipBtn = reveal.getByRole('button', { name: /^(Virar tudo|Flip all)$/ });
  const startBtn = reveal.getByRole('button', { name: /^(Virar o disco|Flip the record)$/ });

  const mode = await reveal.getAttribute('data-reveal-mode').catch(() => null);
  if (mode === 'static') {
    return;
  }

  if (await skipBtn.isVisible({ timeout: 2_000 }).catch(() => false)) {
    await skipBtn.click();
    return;
  }

  if (await startBtn.isVisible({ timeout: 500 }).catch(() => false)) {
    await startBtn.click();
    if (await skipBtn.isVisible({ timeout: 2_000 }).catch(() => false)) {
      await skipBtn.click();
    }
  }
}
