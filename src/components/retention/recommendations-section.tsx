import { TranslationsProvider } from '@/lib/i18n/provider';
import {
  RecommendationsSectionClient,
  type RecommendationsSectionProps,
} from './recommendations-section-client';

export function RecommendationsSection(props: RecommendationsSectionProps) {
  return (
    <TranslationsProvider namespaces={['retrospective']}>
      <RecommendationsSectionClient {...props} />
    </TranslationsProvider>
  );
}
