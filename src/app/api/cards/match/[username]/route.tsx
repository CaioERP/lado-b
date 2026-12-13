import { ImageResponse } from 'next/og';
import type { NextRequest } from 'next/server';
import { CARD_COLORS, getCardFonts } from '@/lib/cards/assets';
import { getMatchDetails, getMatchSummary } from '@/lib/data/match';
import { getProfileByUsername } from '@/lib/data/profiles';
import {
  formatCommonAlbumsCount,
  formatConfidenceLabel,
  formatDecimalPtBr,
  formatMeanAbsDiffPtBr,
} from '@/lib/domain/match';
import { CARD_HEIGHT, CARD_WIDTH, truncateCardText } from '@/lib/domain/retention';
import { formatScore } from '@/lib/domain/score';
import { createClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ username: string }> },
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

  const { username } = await context.params;
  const target = await getProfileByUsername(supabase, username);
  if (!target || !target.username || target.id === user.id) {
    return new Response('Perfil não encontrado', { status: 404 });
  }

  // Strictly uses the caller's session client: match_between/match_details are SECURITY INVOKER.
  const [summary, details, fonts] = await Promise.all([
    getMatchSummary(supabase, user.id, target.id),
    getMatchDetails(supabase, user.id, target.id),
    getCardFonts(),
  ]);

  const hasFullMatch = summary.finalMatch !== null && summary.confidence !== null;
  const hasGenreAffinityOnly = !hasFullMatch && summary.genreAffinityOnly && summary.sGenero !== null;

  if (!hasFullMatch && !hasGenreAffinityOnly) {
    return new Response('Match insuficiente para gerar card', { status: 404 });
  }

  const headlinePct = Math.round(
    hasFullMatch ? (summary.finalMatch ?? 0) : (summary.sGenero ?? 0),
  );
  const subtitle = hasFullMatch
    ? `${formatConfidenceLabel(summary.confidence!)} · ${formatCommonAlbumsCount(summary.commonCount)}`
    : `Afinidade de gênero · ${formatCommonAlbumsCount(summary.commonCount)}`;
  const meanDiffLabel = hasFullMatch ? formatMeanAbsDiffPtBr(summary.meanAbsDiff) : null;
  const topAgreements = details.agreements.slice(0, 2);
  const topClashes = details.clashes.slice(0, 2);
  const targetName = truncateCardText(target.display_name, 22);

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
            Match de gosto
          </span>
        </div>

        {/* Hero match */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px', marginTop: '24px' }}>
          <div
            style={{
              display: 'flex',
              fontFamily: 'Archivo Condensed',
              fontWeight: 800,
              fontSize: 64,
              lineHeight: 1.05,
              color: CARD_COLORS.papel,
            }}
          >
            {`Você e ${targetName}`}
          </div>

          <div style={{ display: 'flex', alignItems: 'baseline', gap: '28px' }}>
            <span
              style={{
                fontFamily: 'Archivo Condensed',
                fontWeight: 800,
                fontSize: 210,
                lineHeight: 0.9,
                color: CARD_COLORS.contraponto,
              }}
            >
              {`${headlinePct}%`}
            </span>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <span style={{ fontSize: 28, fontWeight: 600, color: CARD_COLORS.papel }}>
                {subtitle}
              </span>
              {meanDiffLabel ? (
                <span style={{ fontSize: 24, color: CARD_COLORS.encarte }}>{meanDiffLabel}</span>
              ) : null}
            </div>
          </div>
        </div>

        {/* Highlights: agreements and clashes */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '32px' }}>
          {topAgreements.length > 0 ? (
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: '16px',
                borderTop: `2px solid ${CARD_COLORS.linha}`,
                paddingTop: '28px',
              }}
            >
              <span style={{ fontSize: 24, fontWeight: 600, color: CARD_COLORS.agulha }}>
                Onde vocês concordam
              </span>
              {topAgreements.map((item) => (
                <div
                  key={item.albumId}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    backgroundColor: CARD_COLORS.capa,
                    borderRadius: '14px',
                    padding: '22px 28px',
                  }}
                >
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                    <span style={{ fontSize: 28, fontWeight: 600, color: CARD_COLORS.papel }}>
                      {truncateCardText(item.title, 34)}
                    </span>
                    <span style={{ fontSize: 22, color: CARD_COLORS.encarte }}>
                      {truncateCardText(item.artist, 34)}
                    </span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'baseline', gap: '24px' }}>
                    <span
                      style={{
                        fontFamily: 'Archivo Condensed',
                        fontWeight: 800,
                        fontSize: 48,
                        color: CARD_COLORS.agulha,
                      }}
                    >
                      {formatScore(item.scoreU).replace('.', ',')}
                    </span>
                    <span
                      style={{
                        fontFamily: 'Archivo Condensed',
                        fontWeight: 800,
                        fontSize: 48,
                        color: CARD_COLORS.contraponto,
                      }}
                    >
                      {formatScore(item.scoreV).replace('.', ',')}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          ) : null}

          {topClashes.length > 0 ? (
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: '16px',
                borderTop: `2px solid ${CARD_COLORS.linha}`,
                paddingTop: '28px',
              }}
            >
              <span style={{ fontSize: 24, fontWeight: 600, color: CARD_COLORS.atrito }}>
                Onde vocês brigam
              </span>
              {topClashes.map((item) => (
                <div
                  key={item.albumId}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    backgroundColor: CARD_COLORS.capa,
                    borderRadius: '14px',
                    padding: '22px 28px',
                  }}
                >
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                    <span style={{ fontSize: 28, fontWeight: 600, color: CARD_COLORS.papel }}>
                      {truncateCardText(item.title, 32)}
                    </span>
                    <span style={{ fontSize: 22, color: CARD_COLORS.atrito }}>
                      {`diferença de ${formatDecimalPtBr(item.absDiff)} pts`}
                    </span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'baseline', gap: '24px' }}>
                    <span
                      style={{
                        fontFamily: 'Archivo Condensed',
                        fontWeight: 800,
                        fontSize: 48,
                        color: CARD_COLORS.agulha,
                      }}
                    >
                      {formatScore(item.scoreU).replace('.', ',')}
                    </span>
                    <span
                      style={{
                        fontFamily: 'Archivo Condensed',
                        fontWeight: 800,
                        fontSize: 48,
                        color: CARD_COLORS.contraponto,
                      }}
                    >
                      {formatScore(item.scoreV).replace('.', ',')}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          ) : null}
        </div>

        {/* Footer */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            borderTop: `2px solid ${CARD_COLORS.linha}`,
            paddingTop: '24px',
            fontSize: 22,
            color: CARD_COLORS.encarte,
          }}
        >
          <span>{`@${target.username}`}</span>
          <span>ladob.app</span>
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
