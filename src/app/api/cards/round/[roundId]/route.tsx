import { ImageResponse } from 'next/og';
import type { NextRequest } from 'next/server';
import { CARD_COLORS, fetchCoverDataUri, getCardFonts } from '@/lib/cards/assets';
import { getRoundCardData } from '@/lib/data/rounds';
import {
  CARD_HEIGHT,
  CARD_WIDTH,
  getCardTitleFontSize,
  getReviewCardScoreFontSize,
  truncateCardText,
} from '@/lib/domain/retention';
import { resolveRoundCardHighlight } from '@/lib/domain/round-card';
import { formatAverageScore, formatScore } from '@/lib/domain/score';
import { getTranslator } from '@/lib/i18n/messages';
import { getLocale } from '@/lib/i18n/server';
import { getSiteUrl } from '@/lib/seo/site-url';
import { createClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ roundId: string }> },
) {
  const [locale, supabase] = await Promise.all([getLocale(), createClient()]);
  const t = getTranslator(locale, 'cards');

  if (!supabase) {
    return new Response(t('errUnavailable'), { status: 503 });
  }

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return new Response(t('errUnauthenticated'), { status: 401 });
  }

  const { roundId } = await context.params;
  // Strictly uses the caller's session client: open rounds, blind rounds, and non-members return null -> 404.
  const card = await getRoundCardData(supabase, roundId, user.id);
  if (!card) {
    return new Response(t('errRoundNotFound'), { status: 404 });
  }

  const [fonts, coverDataUri] = await Promise.all([
    getCardFonts(),
    fetchCoverDataUri(card.album.coverUrl),
  ]);

  const titleText = truncateCardText(card.album.title, 64);
  const artistText = truncateCardText(card.album.artist, 52);
  const groupText = truncateCardText(card.groupName, 40);
  const titleFontSize = getCardTitleFontSize(titleText);
  const formattedMean = formatAverageScore(card.mean);
  const scoreFontSize = getReviewCardScoreFontSize(formattedMean);
  const showParticipation = card.ratedCount < card.memberCount;
  const highlight = resolveRoundCardHighlight(card.ratings);

  return new ImageResponse(
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        backgroundColor: CARD_COLORS.vinil,
        color: CARD_COLORS.papel,
        padding: '64px',
        fontFamily: 'Archivo',
      }}
    >
      {/* Top brand bar */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          borderBottom: `2px solid ${CARD_COLORS.linha}`,
          paddingBottom: '28px',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'baseline',
            gap: '10px',
            fontFamily: 'Archivo Condensed',
            fontWeight: 800,
            fontSize: 42,
            letterSpacing: '-0.02em',
          }}
        >
          <span style={{ color: CARD_COLORS.papel }}>Lado</span>
          <span style={{ color: CARD_COLORS.agulha }}>B</span>
        </div>
        <span
          style={{
            fontSize: 24,
            fontWeight: 600,
            color: CARD_COLORS.contraponto,
          }}
        >
          {t('roundBadge', { number: card.roundNumber })}
        </span>
      </div>

      {/* Center album + group average + highlight block */}
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: '44px',
          marginTop: '36px',
          marginBottom: '36px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: '40px' }}>
          {coverDataUri ? (
            <img
              src={coverDataUri}
              alt={titleText}
              width={380}
              height={380}
              style={{
                width: '380px',
                height: '380px',
                objectFit: 'cover',
                borderRadius: '4px',
                flexShrink: 0,
              }}
            />
          ) : (
            <div
              style={{
                width: '380px',
                height: '380px',
                borderRadius: '4px',
                backgroundColor: CARD_COLORS.capa,
                border: `2px solid ${CARD_COLORS.linha}`,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <div
                style={{
                  width: '180px',
                  height: '180px',
                  borderRadius: '9999px',
                  border: `4px solid ${CARD_COLORS.linha}`,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <div
                  style={{
                    width: '44px',
                    height: '44px',
                    borderRadius: '9999px',
                    backgroundColor: CARD_COLORS.contraponto,
                  }}
                />
              </div>
            </div>
          )}

          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              minHeight: '380px',
              flex: 1,
              minWidth: 0,
              gap: '24px',
            }}
          >
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div
                style={{
                  fontFamily: 'Archivo Condensed',
                  fontWeight: 800,
                  fontSize: titleFontSize,
                  lineHeight: 1.04,
                  color: CARD_COLORS.papel,
                }}
              >
                {titleText}
              </div>
              <div
                style={{
                  fontSize: 30,
                  fontWeight: 600,
                  color: CARD_COLORS.encarte,
                  lineHeight: 1.25,
                }}
              >
                {artistText}
              </div>
              {card.album.year ? (
                <div style={{ fontSize: 24, color: CARD_COLORS.encarte }}>
                  {String(card.album.year)}
                </div>
              ) : null}
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: '14px' }}>
                <span
                  style={{
                    fontFamily: 'Archivo Condensed',
                    fontWeight: 800,
                    fontSize: scoreFontSize,
                    lineHeight: 0.9,
                    color: CARD_COLORS.contraponto,
                  }}
                >
                  {formattedMean}
                </span>
                <span
                  style={{
                    fontSize: 34,
                    fontWeight: 600,
                    color: CARD_COLORS.encarte,
                  }}
                >
                  / 10
                </span>
              </div>
              <span
                style={{
                  fontSize: 24,
                  fontWeight: 600,
                  color: CARD_COLORS.encarte,
                }}
              >
                {t('roundGroupAverage')}
              </span>
              {showParticipation ? (
                <span
                  style={{
                    fontSize: 22,
                    color: CARD_COLORS.encarte,
                  }}
                >
                  {t('roundRatedOfTotal', { rated: card.ratedCount, total: card.memberCount })}
                </span>
              ) : null}
            </div>
          </div>
        </div>

        {/* Highlight block: outliers or score range / unanimous fallback */}
        {highlight?.kind === 'outliers' ? (
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: '16px',
              borderTop: `2px solid ${CARD_COLORS.linha}`,
              paddingTop: '28px',
            }}
          >
            <span
              style={{
                fontSize: 24,
                fontWeight: 600,
                color: CARD_COLORS.atrito,
              }}
            >
              {t('roundOutlierHeading')}
            </span>
            {highlight.people.map((person, index) => {
              const nameText = truncateCardText(person.displayName, 28);
              return (
                <div
                  key={`${nameText}-${index}`}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    backgroundColor: CARD_COLORS.capa,
                    borderRadius: '14px',
                    padding: '22px 28px',
                    border: `2px solid ${CARD_COLORS.linha}`,
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '18px',
                      flex: 1,
                      minWidth: 0,
                    }}
                  >
                    <div
                      style={{
                        width: '52px',
                        height: '52px',
                        borderRadius: '9999px',
                        backgroundColor: person.avatarColor || CARD_COLORS.contraponto,
                        color: CARD_COLORS.vinil,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontFamily: 'Archivo Condensed',
                        fontWeight: 800,
                        fontSize: 26,
                        flexShrink: 0,
                      }}
                    >
                      {nameText.slice(0, 1).toUpperCase()}
                    </div>
                    <span
                      style={{
                        fontSize: 28,
                        fontWeight: 600,
                        color: CARD_COLORS.papel,
                      }}
                    >
                      {nameText}
                    </span>
                  </div>
                  <span
                    style={{
                      fontFamily: 'Archivo Condensed',
                      fontWeight: 800,
                      fontSize: 52,
                      color: CARD_COLORS.atrito,
                      flexShrink: 0,
                    }}
                  >
                    {formatScore(person.score)}
                  </span>
                </div>
              );
            })}
          </div>
        ) : highlight ? (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              backgroundColor: CARD_COLORS.capa,
              borderRadius: '16px',
              padding: '28px 36px',
              border: `2px solid ${CARD_COLORS.linha}`,
              fontSize: 28,
              fontWeight: 600,
              color: CARD_COLORS.papel,
            }}
          >
            {highlight.kind === 'unanimous'
              ? t('roundUnanimous', { score: formatScore(highlight.score) })
              : t('roundScoreRange', {
                  min: formatScore(highlight.min),
                  max: formatScore(highlight.max),
                })}
          </div>
        ) : null}
      </div>

      {/* Footer with group name & app host */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          borderTop: `2px solid ${CARD_COLORS.linha}`,
          paddingTop: '28px',
          gap: '24px',
        }}
      >
        <span
          style={{
            fontSize: 24,
            fontWeight: 600,
            color: CARD_COLORS.papel,
            flex: 1,
            minWidth: 0,
          }}
        >
          {groupText}
        </span>
        <span style={{ fontSize: 22, color: CARD_COLORS.encarte, flexShrink: 0 }}>
          {getSiteUrl().host}
        </span>
      </div>
    </div>,
    {
      width: CARD_WIDTH,
      height: CARD_HEIGHT,
      fonts,
      headers: {
        'Cache-Control': 'private, no-store',
      },
    },
  );
}
