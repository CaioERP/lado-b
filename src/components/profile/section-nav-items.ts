import type { SectionNavItem } from '@/components/profile/profile-section-nav';
import {
  profileSectionDomId,
  type PlannedSection,
  type ProfileSectionKey,
} from '@/lib/domain/profile-appearance';

type SectionLabelKey =
  | 'sectionReview'
  | 'sectionTopAlbums'
  | 'sectionTracks'
  | 'sectionNotes'
  | 'sectionNumbers'
  | 'sectionGenres';

const SECTION_LABEL_KEYS: Record<ProfileSectionKey, SectionLabelKey> = {
  review: 'sectionReview',
  top_discos: 'sectionTopAlbums',
  musicas: 'sectionTracks',
  notas: 'sectionNotes',
  numeros: 'sectionNumbers',
  generos: 'sectionGenres',
};

/** Chips / index entries for the planned sections, in the owner's order. */
export function buildSectionNavItems(
  sections: readonly PlannedSection[],
  translate: (key: SectionLabelKey) => string,
  options: { exclude?: readonly ProfileSectionKey[] } = {},
): SectionNavItem[] {
  const excluded = new Set(options.exclude ?? []);
  return sections
    .filter((section) => !excluded.has(section.key))
    .map((section) => ({
      id: profileSectionDomId(section.key),
      label: translate(SECTION_LABEL_KEYS[section.key]),
    }));
}
