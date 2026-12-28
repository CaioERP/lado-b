import { expect, test, type Page } from '@playwright/test';

type SeedUser = 'Nina' | 'Léo' | 'Theo';

async function devLoginAs(page: Page, userName: SeedUser): Promise<void> {
  await page.goto('/login');
  await page.getByRole('button', { name: new RegExp(userName, 'i') }).click();
  await expect(page).toHaveURL(/\/$/);
}

async function getGroupHrefByName(page: Page, name: string): Promise<string> {
  await page.goto('/grupos');
  const link = page.getByRole('link', { name: new RegExp(name, 'i') }).first();
  await expect(link).toBeVisible();
  const href = await link.getAttribute('href');
  expect(href).toMatch(/^\/grupos\/[0-9a-f-]+$/);
  return href!;
}

// Seed: round 5 of Domingo de Disco is open, picked by Léo (5th in the rotation); Theo is 6th.
test.describe('Next picker in the Indicações tab', () => {
  const cases: { viewer: SeedUser; text: string; links: [string, string][] }[] = [
    {
      viewer: 'Nina',
      text: 'Depois de Léo, quem escolhe é Theo',
      links: [
        ['Léo', '/u/leo'],
        ['Theo', '/u/theo'],
      ],
    },
    {
      viewer: 'Theo',
      text: 'Depois de Léo, é a sua vez de escolher',
      links: [['Léo', '/u/leo']],
    },
    {
      viewer: 'Léo',
      text: 'Depois de você, quem escolhe é Theo',
      links: [['Theo', '/u/theo']],
    },
  ];

  for (const { viewer, text, links } of cases) {
    test(`${viewer} sees who picks after the current picker`, async ({ page }) => {
      await devLoginAs(page, viewer);
      const groupHref = await getGroupHrefByName(page, 'Domingo de Disco');
      await page.goto(`${groupHref}?aba=indicacoes`);

      const section = page.getByRole('region', { name: 'Quem escolhe depois' });
      await expect(section).toHaveText(new RegExp(`${text}$`));

      await expect(section.getByRole('link')).toHaveCount(links.length);
      for (const [name, href] of links) {
        await expect(section.getByRole('link', { name, exact: true })).toHaveAttribute(
          'href',
          href,
        );
      }

      const heading = page.getByRole('heading', { level: 2, name: 'Discos indicados' });
      const albumsList = page.getByRole('list', { name: 'Discos indicados ao grupo' });
      const [sectionBox, headingBox, listBox] = await Promise.all([
        section.boundingBox(),
        heading.boundingBox(),
        albumsList.boundingBox(),
      ]);
      expect(sectionBox!.y + sectionBox!.height).toBeLessThanOrEqual(headingBox!.y);
      expect(headingBox!.y + headingBox!.height).toBeLessThanOrEqual(listBox!.y);

      const [linkName, linkHref] = links[0]!;
      await section.getByRole('link', { name: linkName, exact: true }).click();
      await expect(page).toHaveURL(new RegExp(`${linkHref}$`));
    });
  }

  test('is absent from the other tabs and from a group with rounds disabled', async ({ page }) => {
    await devLoginAs(page, 'Nina');
    const domingoHref = await getGroupHrefByName(page, 'Domingo de Disco');
    const clubeHref = await getGroupHrefByName(page, 'Clube do vinil');

    for (const tab of ['rodadas', 'ranking', 'membros']) {
      await page.goto(`${domingoHref}?aba=${tab}`);
      await expect(page.getByRole('navigation', { name: 'Seções do grupo' })).toBeVisible();
      await expect(page.getByTestId('next-picker')).toHaveCount(0);
    }

    await page.goto(`${clubeHref}?aba=indicacoes`);
    await expect(page.getByRole('list', { name: 'Discos indicados ao grupo' })).toBeVisible();
    await expect(page.getByTestId('next-picker')).toHaveCount(0);
  });

  test('is shown in English', async ({ page, context, baseURL }) => {
    await context.addCookies([{ name: 'NEXT_LOCALE', value: 'en', url: baseURL! }]);
    await devLoginAs(page, 'Nina');
    const groupHref = await getGroupHrefByName(page, 'Domingo de Disco');
    await page.goto(`${groupHref}?aba=indicacoes`);

    await expect(page.getByRole('region', { name: 'Who picks next' })).toHaveText(
      /After Léo, Theo picks$/,
    );
    await expect(page.getByRole('heading', { level: 2, name: 'Album pool' })).toBeVisible();
  });
});
