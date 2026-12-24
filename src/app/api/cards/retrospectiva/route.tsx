import { ImageResponse } from 'next/og';
import type { NextRequest } from 'next/server';
import { CARD_COLORS, fetchCoverDataUri, getCardFonts } from '@/lib/cards/assets';
import { isUuid } from '@/lib/data/albums';
import { getGroupRetrospective, getPersonalRetrospective } from '@/lib/data/retention';
import {
  CARD_HEIGHT,
  CARD_WIDTH,
  formatRetroPeriodLabel,
  getRetroRpcRefTime,
  parseRetroPeriod,
  parseRetroRef,
  truncateCardText,
} from '@/lib/domain/retention';
import { formatAverageScore, formatScore } from '@/lib/domain/score';
import { getTranslator } from '@/lib/i18n/messages';
import { getLocale } from '@/lib/i18n/server';
import { getSiteUrl } from '@/lib/seo/site-url';
import { createClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(request: NextRequest) {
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

  const now = new Date();
  const period = parseRetroPeriod(request.nextUrl.searchParams.get('periodo') ?? undefined);
  const { refDate, isCurrent } = parseRetroRef(
    period,
    request.nextUrl.searchParams.get('em') ?? undefined,
    now,
  );
  const refTime = getRetroRpcRefTime(period, refDate, isCurrent);
  const groupId = request.nextUrl.searchParams.get('grupo')?.trim() || null;
  const periodLabel = formatRetroPeriodLabel(period, refDate, locale, { isCurrent, now });

  if (groupId) {
    if (!isUuid(groupId)) {
      return new Response(t('errGroupNotFound'), { status: 404 });
    }

    // Strictly uses the caller's session client: non-members get null -> 404.
    const [groupRes, retro, fonts] = await Promise.all([
      supabase.from('groups').select('id, name').eq('id', groupId).maybeSingle(),
      getGroupRetrospective(supabase, groupId, period, refTime),
      getCardFonts(),
    ]);

    if (!groupRes.data || !retro) {
      return new Response(t('errGroupNotFound'), { status: 404 });
    }

    const bestCover = await fetchCoverDataUri(retro.bestAlbum?.coverUrl ?? null);
    const avgDisplay = formatAverageScore(retro.averageScore);
    const genres = retro.topGenres.slice(0, 4);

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
        {/* Top bar */}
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
            }}
          >
            <span style={{ color: CARD_COLORS.papel }}>Lado</span>
            <span style={{ color: CARD_COLORS.agulha }}>B</span>
          </div>
          <span style={{ fontSize: 24, fontWeight: 600, color: CARD_COLORS.contraponto }}>
            {t('retroBadge', { period: periodLabel })}
          </span>
        </div>

        {/* Group heading & big stats */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '36px' }}>
          <div
            style={{
              fontFamily: 'Archivo Condensed',
              fontWeight: 800,
              fontSize: 64,
              lineHeight: 1.04,
              color: CARD_COLORS.papel,
            }}
          >
            {truncateCardText(groupRes.data.name, 36)}
          </div>

          <div style={{ display: 'flex', gap: '64px' }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
              <span
                style={{
                  fontFamily: 'Archivo Condensed',
                  fontWeight: 800,
                  fontSize: 120,
                  lineHeight: 0.95,
                  color: CARD_COLORS.papel,
                }}
              >
                {retro.reviewCount}
              </span>
              <span style={{ fontSize: 24, color: CARD_COLORS.encarte }}>
                {t('retroGroupReviews', { count: retro.reviewCount })}
              </span>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
              <span
                style={{
                  fontFamily: 'Archivo Condensed',
                  fontWeight: 800,
                  fontSize: 120,
                  lineHeight: 0.95,
                  color: CARD_COLORS.contraponto,
                }}
              >
                {avgDisplay}
              </span>
              <span style={{ fontSize: 24, color: CARD_COLORS.encarte }}>
                {t('retroGroupAverage')}
              </span>
            </div>
          </div>

          {retro.bestAlbum ? (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '28px',
                backgroundColor: CARD_COLORS.capa,
                borderRadius: '16px',
                padding: '28px',
                border: `2px solid ${CARD_COLORS.linha}`,
              }}
            >
              {bestCover ? (
                <img
                  src={bestCover}
                  alt={retro.bestAlbum.title}
                  width={160}
                  height={160}
                  style={{
                    width: '160px',
                    height: '160px',
                    objectFit: 'cover',
                    borderRadius: '4px',
                    flexShrink: 0,
                  }}
                />
              ) : null}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', flex: 1 }}>
                <span style={{ fontSize: 22, fontWeight: 600, color: CARD_COLORS.contraponto }}>
                  {t('retroBestAlbum')}
                </span>
                <span
                  style={{
                    fontFamily: 'Archivo Condensed',
                    fontWeight: 800,
                    fontSize: 44,
                    lineHeight: 1.05,
                  }}
                >
                  {truncateCardText(retro.bestAlbum.title, 34)}
                </span>
                <span style={{ fontSize: 24, color: CARD_COLORS.encarte }}>
                  {truncateCardText(retro.bestAlbum.artist, 34)}
                </span>
              </div>
              <span
                style={{
                  fontFamily: 'Archivo Condensed',
                  fontWeight: 800,
                  fontSize: 68,
                  color: CARD_COLORS.contraponto,
                }}
              >
                {formatAverageScore(retro.bestAlbum.score)}
              </span>
            </div>
          ) : null}

          <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
            {retro.mostActiveMember ? (
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  borderTop: `2px solid ${CARD_COLORS.linha}`,
                  paddingTop: '20px',
                }}
              >
                <span style={{ fontSize: 24, color: CARD_COLORS.encarte }}>
                  {t('retroMostActive')}
                </span>
                <span style={{ fontSize: 28, fontWeight: 600, color: CARD_COLORS.papel }}>
                  {`${retro.mostActiveMember.displayName} (${retro.mostActiveMember.reviewCount})`}
                </span>
              </div>
            ) : null}

            {retro.polemica ? (
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  borderTop: `2px solid ${CARD_COLORS.linha}`,
                  paddingTop: '20px',
                }}
              >
                <span style={{ fontSize: 24, color: CARD_COLORS.atrito }}>
                  {t('retroPolemica')}
                </span>
                <span style={{ fontSize: 28, fontWeight: 600, color: CARD_COLORS.papel }}>
                  {truncateCardText(retro.polemica.albumTitle, 32)}
                </span>
              </div>
            ) : null}

            {genres.length > 0 ? (
              <div
                style={{
                  display: 'flex',
                  gap: '12px',
                  flexWrap: 'wrap',
                  borderTop: `2px solid ${CARD_COLORS.linha}`,
                  paddingTop: '20px',
                }}
              >
                {genres.map((g) => (
                  <span
                    key={g.genreId}
                    style={{
                      border: `2px solid ${CARD_COLORS.linha}`,
                      borderRadius: '9999px',
                      padding: '8px 20px',
                      fontSize: 22,
                      color: CARD_COLORS.encarte,
                    }}
                  >
                    {g.name}
                  </span>
                ))}
              </div>
            ) : null}
          </div>
        </div>

        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            borderTop: `2px solid ${CARD_COLORS.linha}`,
            paddingTop: '24px',
            fontSize: 22,
            color: CARD_COLORS.encarte,
          }}
        >
          <span>{t('retroGroupFooter')}</span>
          <span>{getSiteUrl().host}</span>
        </div>
      </div>,
      {
        width: CARD_WIDTH,
        height: CARD_HEIGHT,
        fonts,
        headers: { 'Cache-Control': 'private, no-store' },
      },
    );
  }

  // Personal retrospective card
  const [profileRes, retro, fonts] = await Promise.all([
    supabase.from('profiles').select('username, display_name').eq('id', user.id).maybeSingle(),
    getPersonalRetrospective(supabase, period, refTime),
    getCardFonts(),
  ]);

  if (!retro) {
    return new Response(t('errRetroUnavailable'), { status: 404 });
  }

  const bestCover = await fetchCoverDataUri(retro.bestAlbum?.coverUrl ?? null);
  const avgDisplay = formatAverageScore(retro.averageScore);
  const displayName = profileRes.data?.display_name ?? t('retroYouFallback');
  const username = profileRes.data?.username ?? '';
  const genres = retro.topGenres.slice(0, 4);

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
      {/* Top bar */}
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
          }}
        >
          <span style={{ color: CARD_COLORS.papel }}>Lado</span>
          <span style={{ color: CARD_COLORS.agulha }}>B</span>
        </div>
        <span style={{ fontSize: 24, fontWeight: 600, color: CARD_COLORS.agulha }}>
          {t('retroBadge', { period: periodLabel })}
        </span>
      </div>

      {/* Main stats */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '36px' }}>
        <div
          style={{
            fontFamily: 'Archivo Condensed',
            fontWeight: 800,
            fontSize: 64,
            lineHeight: 1.04,
          }}
        >
          {truncateCardText(displayName, 32)}
        </div>

        <div style={{ display: 'flex', gap: '64px' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
            <span
              style={{
                fontFamily: 'Archivo Condensed',
                fontWeight: 800,
                fontSize: 120,
                lineHeight: 0.95,
                color: CARD_COLORS.papel,
              }}
            >
              {retro.reviewCount}
            </span>
            <span style={{ fontSize: 24, color: CARD_COLORS.encarte }}>
              {t('retroPersonalAlbums', { count: retro.reviewCount })}
            </span>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
            <span
              style={{
                fontFamily: 'Archivo Condensed',
                fontWeight: 800,
                fontSize: 120,
                lineHeight: 0.95,
                color: CARD_COLORS.agulha,
              }}
            >
              {avgDisplay}
            </span>
            <span style={{ fontSize: 24, color: CARD_COLORS.encarte }}>
              {t('retroPersonalAverage')}
            </span>
          </div>
        </div>

        {retro.bestAlbum ? (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '28px',
              backgroundColor: CARD_COLORS.capa,
              borderRadius: '16px',
              padding: '28px',
              border: `2px solid ${CARD_COLORS.linha}`,
            }}
          >
            {bestCover ? (
              <img
                src={bestCover}
                alt={retro.bestAlbum.title}
                width={160}
                height={160}
                style={{
                  width: '160px',
                  height: '160px',
                  objectFit: 'cover',
                  borderRadius: '4px',
                  flexShrink: 0,
                }}
              />
            ) : null}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', flex: 1 }}>
              <span style={{ fontSize: 22, fontWeight: 600, color: CARD_COLORS.agulha }}>
                {t('retroBestAlbum')}
              </span>
              <span
                style={{
                  fontFamily: 'Archivo Condensed',
                  fontWeight: 800,
                  fontSize: 44,
                  lineHeight: 1.05,
                }}
              >
                {truncateCardText(retro.bestAlbum.title, 34)}
              </span>
              <span style={{ fontSize: 24, color: CARD_COLORS.encarte }}>
                {truncateCardText(retro.bestAlbum.artist, 34)}
              </span>
            </div>
            <span
              style={{
                fontFamily: 'Archivo Condensed',
                fontWeight: 800,
                fontSize: 68,
                color: CARD_COLORS.agulha,
              }}
            >
              {formatScore(retro.bestAlbum.score)}
            </span>
          </div>
        ) : null}

        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          {retro.topMatch ? (
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                borderTop: `2px solid ${CARD_COLORS.linha}`,
                paddingTop: '20px',
              }}
            >
              <span style={{ fontSize: 24, color: CARD_COLORS.encarte }}>{t('retroTopMatch')}</span>
              <span style={{ fontSize: 28, fontWeight: 600, color: CARD_COLORS.contraponto }}>
                {`${retro.topMatch.displayName} · ${Math.round(retro.topMatch.finalMatch)}%`}
              </span>
            </div>
          ) : null}

          {genres.length > 0 ? (
            <div
              style={{
                display: 'flex',
                gap: '12px',
                flexWrap: 'wrap',
                borderTop: `2px solid ${CARD_COLORS.linha}`,
                paddingTop: '20px',
              }}
            >
              {genres.map((g) => (
                <span
                  key={g.genreId}
                  style={{
                    border: `2px solid ${CARD_COLORS.linha}`,
                    borderRadius: '9999px',
                    padding: '8px 20px',
                    fontSize: 22,
                    color: CARD_COLORS.encarte,
                  }}
                >
                  {g.name}
                </span>
              ))}
            </div>
          ) : null}
        </div>
      </div>

      {/* Footer */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          borderTop: `2px solid ${CARD_COLORS.linha}`,
          paddingTop: '24px',
          fontSize: 22,
          color: CARD_COLORS.encarte,
        }}
      >
        <span>{username ? `@${username}` : 'Lado B'}</span>
        <span>{getSiteUrl().host}</span>
      </div>
    </div>,
    {
      width: CARD_WIDTH,
      height: CARD_HEIGHT,
      fonts,
      headers: { 'Cache-Control': 'private, no-store' },
    },
  );
}
