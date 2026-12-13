import { ImageResponse } from 'next/og';
import type { NextRequest } from 'next/server';
import { CARD_COLORS, fetchCoverDataUri, getCardFonts } from '@/lib/cards/assets';
import { isUuid } from '@/lib/data/albums';
import { getGroupRetrospective, getPersonalRetrospective } from '@/lib/data/retention';
import {
  CARD_HEIGHT,
  CARD_WIDTH,
  formatRetroPeriodLabel,
  parseRetroPeriod,
  truncateCardText,
} from '@/lib/domain/retention';
import { formatAverageScore, formatScore } from '@/lib/domain/score';
import { createClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(request: NextRequest) {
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

  const period = parseRetroPeriod(request.nextUrl.searchParams.get('periodo') ?? undefined);
  const groupId = request.nextUrl.searchParams.get('grupo')?.trim() || null;
  const periodLabel = formatRetroPeriodLabel(period);

  if (groupId) {
    if (!isUuid(groupId)) {
      return new Response('Grupo não encontrado', { status: 404 });
    }

    // Strictly uses the caller's session client: non-members get null -> 404.
    const [groupRes, retro, fonts] = await Promise.all([
      supabase.from('groups').select('id, name').eq('id', groupId).maybeSingle(),
      getGroupRetrospective(supabase, groupId, period),
      getCardFonts(),
    ]);

    if (!groupRes.data || !retro) {
      return new Response('Grupo não encontrado', { status: 404 });
    }

    const bestCover = await fetchCoverDataUri(retro.bestAlbum?.coverUrl ?? null);
    const avgDisplay = formatAverageScore(retro.averageScore).replace('.', ',');
    const genres = retro.topGenres.slice(0, 4);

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
              {`Retrospectiva · ${periodLabel}`}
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
                  {retro.reviewCount === 1 ? 'avaliação' : 'avaliações'}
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
                <span style={{ fontSize: 24, color: CARD_COLORS.encarte }}>média do grupo</span>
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
                    Melhor disco do período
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
                  {formatScore(Math.round(retro.bestAlbum.score * 10) / 10).replace('.', ',')}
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
                  <span style={{ fontSize: 24, color: CARD_COLORS.encarte }}>Mais ativo</span>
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
                  <span style={{ fontSize: 24, color: CARD_COLORS.atrito }}>Polêmica</span>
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
            <span>Grupo no Lado B</span>
            <span>ladob.app</span>
          </div>
        </div>
      ),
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
    supabase
      .from('profiles')
      .select('username, display_name')
      .eq('id', user.id)
      .maybeSingle(),
    getPersonalRetrospective(supabase, period),
    getCardFonts(),
  ]);

  if (!retro) {
    return new Response('Retrospectiva indisponível', { status: 404 });
  }

  const bestCover = await fetchCoverDataUri(retro.bestAlbum?.coverUrl ?? null);
  const avgDisplay = formatAverageScore(retro.averageScore).replace('.', ',');
  const displayName = profileRes.data?.display_name ?? 'Você';
  const username = profileRes.data?.username ?? '';
  const genres = retro.topGenres.slice(0, 4);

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
            {`Retrospectiva · ${periodLabel}`}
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
                {retro.reviewCount === 1 ? 'disco avaliado' : 'discos avaliados'}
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
              <span style={{ fontSize: 24, color: CARD_COLORS.encarte }}>sua média</span>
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
                  Melhor disco do período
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
                {formatScore(retro.bestAlbum.score).replace('.', ',')}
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
                <span style={{ fontSize: 24, color: CARD_COLORS.encarte }}>
                  Maior sintonia no período
                </span>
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
          <span>ladob.app</span>
        </div>
      </div>
    ),
    {
      width: CARD_WIDTH,
      height: CARD_HEIGHT,
      fonts,
      headers: { 'Cache-Control': 'private, no-store' },
    },
  );
}
