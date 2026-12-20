import type { Page } from '@playwright/test';

export interface ScrollRevealOptions {
  /** Retained for backwards compatibility with callers; post-reveal renders statically now. */
  skip?: boolean;
}

/**
 * Waits for a round page to finish mounting either its static post-reveal view (`round-reveal`)
 * or its blind progress card (`blind-round-progress`).
 */
export async function scrollRevealIntoView(
  page: Page,
  _options?: ScrollRevealOptions,
): Promise<void> {
  void _options;
  await page
    .getByTestId('round-reveal')
    .or(page.getByTestId('blind-round-progress'))
    .first()
    .waitFor({ state: 'attached', timeout: 10_000 })
    .catch(() => undefined);
}
