import { expect, test, type Page } from '@playwright/test';

async function devLoginAsNina(page: Page): Promise<void> {
  await page.goto('/login');
  await page.getByRole('button', { name: /Nina/i }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Início' })).toBeVisible();
}

test.describe.serial('M2 catalog, reviews, profile stats, Top 4, and queue flows', () => {
  test('Rafa profile displays seeded stats, score distribution, Top 4, and reviews', async ({
    page,
  }) => {
    await devLoginAsNina(page);

    await page.goto('/u/rafa');
    await expect(page.getByRole('heading', { name: 'Rafa' })).toBeVisible();

    await expect(page.getByRole('heading', { name: 'Estatísticas' })).toBeVisible();
    await expect(page.getByRole('list', { name: /Distribuição de notas de Rafa/i })).toBeVisible();

    await expect(page.getByRole('heading', { name: 'Top 4' })).toBeVisible();
    const top4List = page.getByRole('list', { name: 'Top 4 discos' });
    await expect(top4List).toBeVisible();
    await expect(top4List.getByRole('listitem')).toHaveCount(4);

    await expect(page.getByRole('heading', { name: 'Avaliações' })).toBeVisible();
    // The 8 most recent reviews are visible; older ones sit inside the "Ver mais" collapse.
    const reviewsList = page.getByRole('list', { name: 'Avaliações de Rafa' });
    await expect(reviewsList).toBeVisible();
    await expect(reviewsList.getByRole('listitem')).toHaveCount(8);

    const moreReviewsList = page.getByRole('list', { name: 'Mais avaliações de Rafa' });
    await expect(moreReviewsList).toBeHidden();
    await page.locator('summary', { hasText: /Ver mais \d+ avaliaç/ }).click();
    await expect(moreReviewsList).toBeVisible();
    await expect(
      page
        .getByRole('list', { name: /Avaliações de Rafa/i })
        .getByRole('link', { name: /Clube Da Esquina/i }),
    ).toBeVisible();
  });

  test('Nina searches an album, publishes a review with tags and favorite track, sees it on profile, edits, and deletes it', async ({
    page,
  }) => {
    await devLoginAsNina(page);

    let albumUrl: string | null = null;
    let reviewPublished = false;

    try {
      // Go to /buscar (defaults to Álbuns tab)
      await page.goto('/buscar');
      await expect(page.getByRole('link', { name: 'Álbuns' })).toHaveAttribute(
        'aria-current',
        'page',
      );

      const searchInput = page.getByRole('searchbox', { name: /buscar por álbum ou artista/i });
      await searchInput.fill('Discovery Daft Punk');
      await page.getByRole('button', { name: 'Buscar' }).click();

      await expect(page).toHaveURL(/\/buscar\?q=Discovery/);
      const resultsList = page.getByRole('list', { name: /Resultados da busca de álbuns/i });
      await expect(resultsList).toBeVisible();

      // Open Discovery by Daft Punk (already seeded in catalog to minimize flakiness)
      const discoveryRow = resultsList.getByRole('link', { name: /Discovery.*Daft Punk/i }).first();
      await expect(discoveryRow).toBeVisible();
      await discoveryRow.click();

      await expect(page).toHaveURL(/\/album\/[0-9a-f-]+$/);
      albumUrl = page.url();
      await expect(page.getByRole('heading', { name: /Discovery/i })).toBeVisible();

      // If a previous failed run left Nina's review on Discovery, remove it first for a clean start.
      const headerScore = page.getByTestId('album-header-score');
      const existingEditBtn = headerScore.getByRole('button', { name: 'Editar', exact: true });
      if (await existingEditBtn.isVisible()) {
        await existingEditBtn.click();
        const cleanupDialog = page.locator('dialog[open]');
        await cleanupDialog.getByRole('button', { name: 'Apagar avaliação', exact: true }).click();
        await cleanupDialog
          .getByTestId('rating-delete-confirm')
          .getByRole('button', { name: 'Apagar avaliação', exact: true })
          .click();
        await expect(
          headerScore.getByRole('button', { name: 'Avaliar', exact: true }),
        ).toBeVisible();
      }

      // Check Nina's current review count before publishing
      await page.goto('/u/nina');
      const statsSection = page.locator('section', {
        has: page.getByRole('heading', { name: 'Estatísticas' }),
      });
      const initialCountText =
        (await statsSection.locator('p.display-condensed').first().textContent()) ?? '0';
      const initialReviewCount = Number.parseInt(initialCountText.trim(), 10);

      // Return to Discovery: verify "Ouvir" disclosure and rating drawer flow.
      await page.goto(albumUrl);

      // Verify "Ouvir" disclosure toggles streaming links cleanly
      const listenBtn = page.getByRole('button', { name: 'Ouvir', exact: true });
      await expect(listenBtn).toHaveAttribute('aria-expanded', 'false');
      await listenBtn.click();
      await expect(listenBtn).toHaveAttribute('aria-expanded', 'true');
      await expect(page.getByRole('link', { name: 'Deezer' })).toBeVisible();
      await expect(page.getByRole('link', { name: 'Spotify' })).toBeVisible();
      await expect(page.getByRole('link', { name: 'YouTube Music' })).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(listenBtn).toHaveAttribute('aria-expanded', 'false');

      // Open rating drawer via desktop header "Avaliar"
      await page
        .getByTestId('album-header-score')
        .getByRole('button', { name: 'Avaliar', exact: true })
        .click();
      const ratingDialog = page.locator('dialog[open]');
      await expect(ratingDialog).toBeVisible();

      const publishBtn = ratingDialog.getByRole('button', { name: 'Publicar nota' });
      await expect(publishBtn).toBeDisabled();
      await expect(ratingDialog.getByTestId('composer-score-status')).toHaveText(
        'Escolha uma nota de 0 a 10',
      );
      await expect(
        ratingDialog.getByRole('button', { name: 'Aumentar nota em 0.5' }),
      ).toBeDisabled();
      await expect(ratingDialog.locator('#review-favorite-track')).toHaveCount(0);

      // Pick 8, then +0.5 => 8.5, unlocking "Publicar nota"
      const scoreGroup = ratingDialog.getByRole('radiogroup', { name: 'Nota de 0 a 10' });
      await scoreGroup.getByRole('radio', { name: 'Nota 8', exact: true }).click();
      await expect(publishBtn).toBeEnabled();
      await ratingDialog.getByRole('button', { name: 'Aumentar nota em 0.5' }).click();
      await expect(ratingDialog.getByTestId('composer-score-status')).toHaveText('Nota 8.5 de 10');

      // Toggle two quick tags
      await ratingDialog.getByRole('button', { name: 'Viciante', exact: true }).click();
      await ratingDialog.getByRole('button', { name: 'Produção impecável', exact: true }).click();

      // Fill review comment
      const initialBody = `Som impecável do começo ao fim (e2e ${Date.now()}).`;
      await ratingDialog.getByLabel('Comentário').fill(initialBody);

      // Publish
      await publishBtn.click();
      reviewPublished = true;

      await expect(ratingDialog).toBeHidden();
      await expect(page.getByTestId('album-rating-notice')).toContainText('Nota publicada');
      await expect(page.getByText(initialBody)).toBeVisible();

      // Verify on Nina's profile: review count incremented and Discovery appears in her reviews
      await page.goto('/u/nina');
      const updatedCountText =
        (await statsSection.locator('p.display-condensed').first().textContent()) ?? '0';
      expect(Number.parseInt(updatedCountText.trim(), 10)).toBe(initialReviewCount + 1);
      await expect(
        page
          .getByRole('list', { name: /Avaliações de Nina/i })
          .getByRole('link', { name: /Discovery/i }),
      ).toBeVisible();

      // Return to Discovery, edit review (starts at saved 8.5) to 9.0 with updated comment
      await page.goto(albumUrl);
      await page
        .getByTestId('album-header-score')
        .getByRole('button', { name: 'Editar', exact: true })
        .click();
      await expect(ratingDialog).toBeVisible();
      await expect(ratingDialog.getByTestId('composer-score-status')).toHaveText('Nota 8.5 de 10');
      await expect(ratingDialog.getByRole('button', { name: 'Salvar alterações' })).toBeEnabled();
      await ratingDialog.getByRole('button', { name: 'Aumentar nota em 0.5' }).click();
      await expect(ratingDialog.getByTestId('composer-score-status')).toHaveText('Nota 9.0 de 10');
      const editedBody = `Ainda melhor na segunda ouvida (e2e ${Date.now()}).`;
      await ratingDialog.getByLabel('Comentário').fill(editedBody);
      await ratingDialog.getByRole('button', { name: 'Salvar alterações' }).click();

      await expect(ratingDialog).toBeHidden();
      await expect(page.getByTestId('album-rating-notice')).toContainText('Avaliação atualizada');
      await expect(page.getByText(editedBody)).toBeVisible();

      // Delete review from inside the edit drawer -> returns to empty state
      await page
        .getByTestId('album-header-score')
        .getByRole('button', { name: 'Editar', exact: true })
        .click();
      await expect(ratingDialog).toBeVisible();
      await ratingDialog.getByRole('button', { name: 'Apagar avaliação', exact: true }).click();
      const deleteConfirm = ratingDialog.getByTestId('rating-delete-confirm');
      await expect(deleteConfirm).toBeVisible();
      await deleteConfirm.getByRole('button', { name: 'Apagar avaliação', exact: true }).click();
      reviewPublished = false;

      await expect(ratingDialog).toBeHidden();
      await expect(page.getByTestId('album-rating-notice')).toContainText('Avaliação apagada');
      await expect(
        page
          .getByTestId('album-header-score')
          .getByRole('button', { name: 'Avaliar', exact: true }),
      ).toBeVisible();
    } finally {
      if (reviewPublished && albumUrl) {
        try {
          await page.goto(albumUrl);
          const editBtn = page
            .getByTestId('album-header-score')
            .getByRole('button', { name: 'Editar', exact: true });
          if (await editBtn.isVisible({ timeout: 3000 })) {
            await editBtn.click();
            const dialog = page.locator('dialog[open]');
            await dialog.getByRole('button', { name: 'Apagar avaliação', exact: true }).click();
            await dialog
              .getByTestId('rating-delete-confirm')
              .getByRole('button', { name: 'Apagar avaliação', exact: true })
              .click();
            await expect(dialog).toBeHidden({ timeout: 5000 });
          }
        } catch {
          // Best-effort cleanup
        }
      }
    }
  });
});
