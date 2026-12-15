import { ImageResponse } from 'next/og';
import type { NextRequest } from 'next/server';
import { CARD_COLORS, fetchCoverDataUri, getCardFonts } from '@/lib/cards/assets';
import { getVisibleReviewForCard } from '@/lib/data/retention';
import {
  CARD_HEIGHT,
  CARD_WIDTH,
  getCardTitleFontSize,
  getReviewCardScoreFontSize,
  truncateCardText,
} from '@/lib/domain/retention';
import { formatScore } from '@/lib/domain/score';
import { getSiteUrl } from '@/lib/seo/site-url';
import { createClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ reviewId: string }> },
) {
  const supabase = await createClient();
  if (!supabase) {
    return new Response('Serviço indisponível', { status: 503 });
  }

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return new Response('Não autenticado', { status: 401 });
  }

  const { reviewId } = await context.params;
  // Strictly uses the caller's session client: RLS + review_visible_to() hide blind-round reviews.
  const review = await getVisibleReviewForCard(supabase, reviewId);
  if (!review) {
    return new Response('Avaliação não encontrada', { status: 404 });
  }

  const [fonts, coverDataUri] = await Promise.all([
    getCardFonts(),
    fetchCoverDataUri(review.album.coverUrl),
  ]);

  const isOwn = review.userId === user.id;
  const formattedScore = formatScore(review.score);
  const scoreFontSize = getReviewCardScoreFontSize(formattedScore);
  const titleText = truncateCardText(review.album.title, 64);
  const artistText = truncateCardText(review.album.artist, 52);
  const titleFontSize = getCardTitleFontSize(titleText);
  const excerpt = review.body ? truncateCardText(review.body, 150) : null;
  const visibleTags = review.tags.slice(0, 3);

  return new ImageResponse(
    (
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
              color: CARD_COLORS.encarte,
            }}
          >
            Avaliação
          </span>
        </div>

        {/* Center album + huge score */}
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
                      backgroundColor: CARD_COLORS.agulha,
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
                height: '380px',
                flex: 1,
                minWidth: 0,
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
                {review.album.year ? (
                  <div style={{ fontSize: 24, color: CARD_COLORS.encarte }}>
                    {String(review.album.year)}
                  </div>
                ) : null}
              </div>

              <div style={{ display: 'flex', alignItems: 'baseline', gap: '14px' }}>
                <span
                  style={{
                    fontFamily: 'Archivo Condensed',
                    fontWeight: 800,
                    fontSize: scoreFontSize,
                    lineHeight: 0.9,
                    color: isOwn ? CARD_COLORS.agulha : CARD_COLORS.papel,
                  }}
                >
                  {formattedScore}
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
            </div>
          </div>

          {excerpt ? (
            <div
              style={{
                display: 'flex',
                backgroundColor: CARD_COLORS.capa,
                borderRadius: '16px',
                padding: '32px 36px',
                border: `2px solid ${CARD_COLORS.linha}`,
                fontSize: 30,
                lineHeight: 1.45,
                color: CARD_COLORS.papel,
              }}
            >
              {`“${excerpt}”`}
            </div>
          ) : null}

          {review.favoriteTrackTitle || visibleTags.length > 0 ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
              {review.favoriteTrackTitle ? (
                <div style={{ display: 'flex', gap: '12px', fontSize: 26 }}>
                  <span style={{ color: CARD_COLORS.encarte }}>Faixa favorita:</span>
                  <span style={{ fontWeight: 600, color: CARD_COLORS.papel }}>
                    {truncateCardText(review.favoriteTrackTitle, 44)}
                  </span>
                </div>
              ) : null}

              {visibleTags.length > 0 ? (
                <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
                  {visibleTags.map((tag) => (
                    <span
                      key={tag}
                      style={{
                        border: `2px solid ${CARD_COLORS.linha}`,
                        borderRadius: '9999px',
                        padding: '8px 22px',
                        fontSize: 22,
                        color: CARD_COLORS.encarte,
                      }}
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              ) : null}
            </div>
          ) : null}
        </div>

        {/* Footer with reviewer */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            borderTop: `2px solid ${CARD_COLORS.linha}`,
            paddingTop: '28px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '18px' }}>
            <div
              style={{
                width: '56px',
                height: '56px',
                borderRadius: '9999px',
                backgroundColor: review.author.avatarColor || CARD_COLORS.contraponto,
                color: CARD_COLORS.vinil,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontFamily: 'Archivo Condensed',
                fontWeight: 800,
                fontSize: 28,
              }}
            >
              {review.author.displayName.slice(0, 1).toUpperCase()}
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
              <span style={{ fontSize: 28, fontWeight: 600, color: CARD_COLORS.papel }}>
                {truncateCardText(review.author.displayName, 28)}
              </span>
              <span style={{ fontSize: 22, color: CARD_COLORS.encarte }}>
                {`@${review.author.username}`}
              </span>
            </div>
          </div>

          <span style={{ fontSize: 22, color: CARD_COLORS.encarte }}>{getSiteUrl().host}</span>
        </div>
      </div>
    ),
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
