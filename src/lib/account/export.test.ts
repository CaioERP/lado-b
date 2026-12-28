import { describe, expect, it } from 'vitest';
import {
  ACCOUNT_EXPORT_SCHEMA_VERSION,
  buildAccountExportPayload,
  buildExportFilename,
  formatExportDate,
  sanitizeExportUsername,
} from './export';

describe('account export filename helpers', () => {
  it('formats dates in America/Sao_Paulo as YYYY-MM-DD', () => {
    // 2026-12-14T01:30:00Z is still 2026-12-13 22:30 in America/Sao_Paulo (UTC-3).
    const lateUtc = new Date('2026-12-14T01:30:00.000Z');
    expect(formatExportDate(lateUtc, 'America/Sao_Paulo')).toBe('2026-12-13');
    expect(formatExportDate(lateUtc, 'UTC')).toBe('2026-12-14');
  });

  it('sanitizes usernames safely for Content-Disposition filenames', () => {
    expect(sanitizeExportUsername('nina')).toBe('nina');
    expect(sanitizeExportUsername('@Nina_99')).toBe('nina_99');
    expect(sanitizeExportUsername('  caio.silva  ')).toBe('caio.silva');
    expect(sanitizeExportUsername('bad"name;\r\n')).toBe('bad-name');
    expect(sanitizeExportUsername('')).toBe('conta');
    expect(sanitizeExportUsername(null)).toBe('conta');
    expect(sanitizeExportUsername(undefined)).toBe('conta');
  });

  it('builds lado-b-<username>-<YYYY-MM-DD>.json filenames', () => {
    const fixedDate = new Date('2026-12-13T15:00:00.000Z');
    expect(buildExportFilename('nina', fixedDate, 'America/Sao_Paulo')).toBe(
      'lado-b-nina-2026-12-13.json',
    );
    expect(buildExportFilename(null, fixedDate, 'America/Sao_Paulo')).toBe(
      'lado-b-conta-2026-12-13.json',
    );
  });
});

describe('buildAccountExportPayload', () => {
  it('shapes all user export sections deterministically without leaking extra fields', () => {
    const exportedAt = new Date('2026-12-13T15:00:00.000Z');

    const payload = buildAccountExportPayload({
      exportedAt,
      email: 'nina@ladob.dev',
      profile: {
        id: 'user-1',
        username: 'nina',
        display_name: 'Nina',
        bio: 'Ouvindo discos',
        avatar_url: 'https://example.com/nina.webp',
        avatar_color: '#D7F75B',
        locale: 'pt-BR',
        is_public: true,
        top_albums_size: 8,
        top_albums_mode: 'manual',
        top_tracks_mode: 'manual',
        section_order: ['top_albums', 'reviews'],
        hidden_sections: ['stats'],
        pinned_review_id: 'rev-1',
        now_playing_album_id: 'alb-1',
        now_playing_set_at: '2026-12-12T10:00:00.000Z',
        banner_mode: 'album',
        banner_pattern: 'vinyl',
        banner_color: '#111111',
        banner_album_id: 'alb-2',
        banner_photo_path: 'user-1/banner.webp',
        created_at: '2026-12-01T10:00:00.000Z',
        updated_at: '2026-12-10T10:00:00.000Z',
      },
      reviews: [
        {
          id: 'rev-1',
          score: 9.5,
          body: 'Obra-prima',
          created_at: '2026-12-02T12:00:00.000Z',
          updated_at: '2026-12-03T12:00:00.000Z',
          album: {
            id: 'alb-1',
            deezer_id: 12345,
            title: 'Clube da Esquina',
            artist: 'Milton Nascimento & Lô Borges',
            year: 2003,
            original_year: 1972,
          },
          favorite_track: {
            title: 'Tudo Que Você Podia Ser',
            disc_number: 1,
            position: 1,
          },
          tags: [{ tag: 'Viciante' }, { tag: 'Clássico' }],
        },
      ],
      trackRatings: [
        {
          score: 10,
          created_at: '2026-12-02T12:05:00.000Z',
          updated_at: '2026-12-02T12:05:00.000Z',
          track: {
            id: 'trk-1',
            title: 'Tudo Que Você Podia Ser',
            disc_number: 1,
            position: 1,
          },
          album: {
            id: 'alb-1',
            deezer_id: 12345,
            title: 'Clube da Esquina',
            artist: 'Milton Nascimento & Lô Borges',
            year: 2003,
            original_year: 1972,
          },
        },
      ],
      topAlbums: [
        {
          position: 2,
          created_at: '2026-12-05T10:00:00.000Z',
          album: {
            id: 'alb-2',
            deezer_id: 67890,
            title: 'Blonde',
            artist: 'Frank Ocean',
            year: 2016,
          },
        },
        {
          position: 1,
          created_at: '2026-12-04T10:00:00.000Z',
          album: {
            id: 'alb-1',
            deezer_id: 12345,
            title: 'Clube da Esquina',
            artist: 'Milton Nascimento & Lô Borges',
            year: 1972,
          },
        },
      ],
      topTracks: [
        {
          position: 1,
          created_at: '2026-12-04T10:05:00.000Z',
          track: {
            id: 'trk-1',
            title: 'Tudo Que Você Podia Ser',
            disc_number: 1,
            position: 1,
          },
          album: {
            id: 'alb-1',
            deezer_id: 12345,
            title: 'Clube da Esquina',
            artist: 'Milton Nascimento & Lô Borges',
            year: 2003,
            original_year: 1972,
          },
        },
      ],
      following: [
        {
          created_at: '2026-12-02T10:00:00.000Z',
          profile: { username: 'leo', display_name: 'Léo' },
        },
      ],
      followers: [
        {
          created_at: '2026-12-03T10:00:00.000Z',
          profile: { username: 'rafa', display_name: 'Rafa' },
        },
      ],
      groupMemberships: [
        {
          role: 'owner',
          joined_at: '2026-12-01T11:00:00.000Z',
          rotation_order: 1,
          group: { id: 'grp-1', name: 'Domingo de Disco' },
        },
      ],
      listenQueue: [
        {
          added_at: '2026-12-06T10:00:00.000Z',
          album: {
            id: 'alb-3',
            deezer_id: 99999,
            title: 'Acabou Chorare',
            artist: 'Novos Baianos',
            year: 1972,
          },
          recommender: { username: 'leo' },
        },
      ],
      comments: [
        {
          id: 'cmt-1',
          body: 'Concordo demais',
          created_at: '2026-12-07T10:00:00.000Z',
          edited_at: null,
          group: { id: 'grp-1', name: 'Domingo de Disco' },
          review: {
            id: 'rev-other',
            album: {
              id: 'alb-2',
              title: 'Blonde',
              artist: 'Frank Ocean',
              year: 2016,
            },
          },
        },
      ],
      reactions: [
        {
          kind: 'fogo',
          created_at: '2026-12-07T11:00:00.000Z',
          group: { id: 'grp-1', name: 'Domingo de Disco' },
          review: {
            id: 'rev-other',
            album: {
              id: 'alb-2',
              title: 'Blonde',
              artist: 'Frank Ocean',
              year: 2016,
            },
          },
        },
      ],
      roundPicks: [
        {
          id: 'rnd-1',
          number: 1,
          picker_deadline: '2026-12-03T10:00:00.000Z',
          opens_at: '2026-12-02T10:00:00.000Z',
          closes_at: '2026-12-09T10:00:00.000Z',
          created_at: '2026-12-01T12:00:00.000Z',
          group: { id: 'grp-1', name: 'Domingo de Disco' },
          album: {
            id: 'alb-1',
            deezer_id: 12345,
            title: 'Clube da Esquina',
            artist: 'Milton Nascimento & Lô Borges',
            year: 1972,
          },
        },
      ],
      discoveryFeedback: [
        {
          deezer_album_id: 555111,
          deezer_artist_id: 999,
          kind: 'known',
          created_at: '2026-12-10T09:00:00.000Z',
        },
      ],
      groupAlbums: [
        {
          note: 'Ouvir no fone',
          added_at: '2026-12-08T10:00:00.000Z',
          group: { id: 'grp-1', name: 'Domingo de Disco' },
          album: {
            id: 'alb-1',
            deezer_id: 12345,
            title: 'Clube da Esquina',
            artist: 'Milton Nascimento & Lô Borges',
            year: 2003,
            original_year: 1972,
          },
        },
      ],
      albumTagsGiven: [
        {
          created_at: '2026-12-08T10:05:00.000Z',
          group: { id: 'grp-1', name: 'Domingo de Disco' },
          album: {
            id: 'alb-1',
            deezer_id: 12345,
            title: 'Clube da Esquina',
            artist: 'Milton Nascimento & Lô Borges',
            year: 1972,
          },
          person: { username: 'leo', display_name: 'Léo' },
        },
      ],
      albumTagsReceived: [
        {
          created_at: '2026-12-09T10:05:00.000Z',
          group: { id: 'grp-1', name: 'Domingo de Disco' },
          album: {
            id: 'alb-2',
            deezer_id: 67890,
            title: 'Blonde',
            artist: 'Frank Ocean',
            year: 2016,
          },
          person: { username: 'rafa', display_name: 'Rafa' },
        },
      ],
      mentionsMade: [
        {
          created_at: '2026-12-08T11:00:00.000Z',
          review_id: 'rev-1',
          album: {
            id: 'alb-1',
            deezer_id: 12345,
            title: 'Clube da Esquina',
            artist: 'Milton Nascimento & Lô Borges',
            year: 1972,
          },
          mentioned_user: { username: 'leo', display_name: 'Léo' },
        },
      ],
      mentionsReceived: [
        {
          created_at: '2026-12-09T11:00:00.000Z',
          notified_at: '2026-12-09T11:05:00.000Z',
          review_id: 'rev-other',
          album: {
            id: 'alb-2',
            deezer_id: 67890,
            title: 'Blonde',
            artist: 'Frank Ocean',
            year: 2016,
          },
          author: { username: 'rafa', display_name: 'Rafa' },
        },
      ],
      notifications: [
        {
          kind: 'review_mention',
          payload: { actor_username: 'rafa', album_title: 'Blonde' },
          created_at: '2026-12-09T11:05:00.000Z',
          read_at: null,
        },
      ],
      pushPreferences: {
        disabled_kinds: ['weekly_retro'],
        updated_at: '2026-12-10T11:00:00.000Z',
      },
      pushDevices: [
        {
          user_agent: 'Mozilla/5.0',
          created_at: '2026-12-01T12:00:00.000Z',
          last_success_at: '2026-12-11T12:00:00.000Z',
        },
      ],
    });

    expect(ACCOUNT_EXPORT_SCHEMA_VERSION).toBe(2);
    expect(payload.schema_version).toBe(2);
    expect(payload.exported_at).toBe('2026-12-13T15:00:00.000Z');
    expect(payload.profile?.username).toBe('nina');
    expect(payload.profile?.email).toBe('nina@ladob.dev');
    expect(payload.profile?.locale).toBe('pt-BR');
    expect(payload.profile?.is_public).toBe(true);
    expect(payload.profile?.top_albums_size).toBe(8);
    expect(payload.profile?.top_albums_mode).toBe('manual');
    expect(payload.profile?.top_tracks_mode).toBe('manual');
    expect(payload.profile?.section_order).toEqual(['top_albums', 'reviews']);
    expect(payload.profile?.hidden_sections).toEqual(['stats']);
    expect(payload.profile?.pinned_review_id).toBe('rev-1');
    expect(payload.profile?.now_playing_album_id).toBe('alb-1');
    expect(payload.profile?.now_playing_set_at).toBe('2026-12-12T10:00:00.000Z');
    expect(payload.profile?.banner_mode).toBe('album');
    expect(payload.profile?.banner_pattern).toBe('vinyl');
    expect(payload.profile?.banner_color).toBe('#111111');
    expect(payload.profile?.banner_album_id).toBe('alb-2');
    expect(payload.profile?.banner_photo_path).toBe('user-1/banner.webp');
    expect(payload.reviews).toHaveLength(1);
    expect(payload.reviews[0]?.tags).toEqual(['Clássico', 'Viciante']);
    expect(payload.reviews[0]?.favorite_track).toBe('Tudo Que Você Podia Ser');
    expect(payload.reviews[0]?.album?.title).toBe('Clube da Esquina');
    expect(payload.reviews[0]?.album?.year).toBe(1972);
    expect(payload.track_ratings).toHaveLength(1);
    expect(payload.track_ratings[0]?.score).toBe(10);
    expect(payload.track_ratings[0]?.track?.title).toBe('Tudo Que Você Podia Ser');
    expect(payload.track_ratings[0]?.album?.year).toBe(1972);
    expect(payload.top_albums.map((item) => item.position)).toEqual([1, 2]);
    expect(payload.top_tracks).toHaveLength(1);
    expect(payload.top_tracks[0]?.track?.title).toBe('Tudo Que Você Podia Ser');
    expect(payload.top_tracks[0]?.album?.year).toBe(1972);
    expect(payload.follows.following).toEqual([
      { username: 'leo', display_name: 'Léo', followed_at: '2026-12-02T10:00:00.000Z' },
    ]);
    expect(payload.follows.followers).toEqual([
      { username: 'rafa', display_name: 'Rafa', followed_at: '2026-12-03T10:00:00.000Z' },
    ]);
    expect(payload.groups).toEqual([
      {
        group_id: 'grp-1',
        group_name: 'Domingo de Disco',
        role: 'owner',
        rotation_order: 1,
        joined_at: '2026-12-01T11:00:00.000Z',
      },
    ]);
    expect(payload.listen_queue[0]?.recommended_by_username).toBe('leo');
    expect(payload.comments[0]?.group_name).toBe('Domingo de Disco');
    expect(payload.comments[0]?.album?.title).toBe('Blonde');
    expect(payload.reactions[0]?.kind).toBe('fogo');
    expect(payload.round_picks[0]?.round_number).toBe(1);
    expect(payload.round_picks[0]?.album?.title).toBe('Clube da Esquina');
    expect(payload.discovery_feedback).toEqual([
      {
        deezer_album_id: 555111,
        deezer_artist_id: 999,
        kind: 'known',
        created_at: '2026-12-10T09:00:00.000Z',
      },
    ]);
    expect(payload.group_albums).toEqual([
      {
        group_id: 'grp-1',
        group_name: 'Domingo de Disco',
        album: {
          id: 'alb-1',
          deezer_id: 12345,
          title: 'Clube da Esquina',
          artist: 'Milton Nascimento & Lô Borges',
          year: 1972,
        },
        note: 'Ouvir no fone',
        added_at: '2026-12-08T10:00:00.000Z',
      },
    ]);
    expect(payload.album_tags).toEqual({
      given: [
        {
          group_id: 'grp-1',
          group_name: 'Domingo de Disco',
          album: {
            id: 'alb-1',
            deezer_id: 12345,
            title: 'Clube da Esquina',
            artist: 'Milton Nascimento & Lô Borges',
            year: 1972,
          },
          person: { username: 'leo', display_name: 'Léo' },
          created_at: '2026-12-08T10:05:00.000Z',
        },
      ],
      received: [
        {
          group_id: 'grp-1',
          group_name: 'Domingo de Disco',
          album: {
            id: 'alb-2',
            deezer_id: 67890,
            title: 'Blonde',
            artist: 'Frank Ocean',
            year: 2016,
          },
          person: { username: 'rafa', display_name: 'Rafa' },
          created_at: '2026-12-09T10:05:00.000Z',
        },
      ],
    });
    expect(payload.mentions).toEqual({
      made: [
        {
          review_id: 'rev-1',
          album: {
            id: 'alb-1',
            deezer_id: 12345,
            title: 'Clube da Esquina',
            artist: 'Milton Nascimento & Lô Borges',
            year: 1972,
          },
          mentioned_user: { username: 'leo', display_name: 'Léo' },
          created_at: '2026-12-08T11:00:00.000Z',
        },
      ],
      received: [
        {
          review_id: 'rev-other',
          album: {
            id: 'alb-2',
            deezer_id: 67890,
            title: 'Blonde',
            artist: 'Frank Ocean',
            year: 2016,
          },
          author: { username: 'rafa', display_name: 'Rafa' },
          created_at: '2026-12-09T11:00:00.000Z',
          notified_at: '2026-12-09T11:05:00.000Z',
        },
      ],
    });
    expect(payload.notifications).toEqual([
      {
        kind: 'review_mention',
        payload: { actor_username: 'rafa', album_title: 'Blonde' },
        created_at: '2026-12-09T11:05:00.000Z',
        read_at: null,
      },
    ]);
    expect(payload.push).toEqual({
      preferences: {
        disabled_kinds: ['weekly_retro'],
        updated_at: '2026-12-10T11:00:00.000Z',
      },
      devices: [
        {
          user_agent: 'Mozilla/5.0',
          created_at: '2026-12-01T12:00:00.000Z',
          last_success_at: '2026-12-11T12:00:00.000Z',
        },
      ],
    });
  });

  it('never exports push keys, endpoints or invite tokens', () => {
    const payload = buildAccountExportPayload({
      exportedAt: new Date('2026-12-13T15:00:00.000Z'),
      email: 'nina@ladob.dev',
      profile: null,
      reviews: [],
      topAlbums: [],
      following: [],
      followers: [],
      groupMemberships: [],
      listenQueue: [],
      comments: [],
      reactions: [],
      roundPicks: [],
      pushDevices: [
        {
          user_agent: 'Firefox/135.0',
          created_at: '2026-12-01T12:00:00.000Z',
          last_success_at: null,
          endpoint: 'https://push.example/secret-endpoint',
          p256dh: 'secret-p256dh-key',
          auth: 'secret-auth-key',
          token: 'secret-invite-token',
        } as unknown as {
          user_agent: string | null;
          created_at: string;
          last_success_at: string | null;
        },
      ],
    });

    const serialized = JSON.stringify(payload);
    expect(serialized).not.toContain('endpoint');
    expect(serialized).not.toContain('p256dh');
    expect(serialized).not.toContain('auth');
    expect(serialized).not.toContain('token');
    expect(payload.push.devices).toEqual([
      {
        user_agent: 'Firefox/135.0',
        created_at: '2026-12-01T12:00:00.000Z',
        last_success_at: null,
      },
    ]);
  });

  it('defaults omitted optional sections to empty lists and null push preferences', () => {
    const payload = buildAccountExportPayload({
      exportedAt: new Date('2026-12-13T15:00:00.000Z'),
      email: null,
      profile: null,
      reviews: [],
      topAlbums: [],
      following: [],
      followers: [],
      groupMemberships: [],
      listenQueue: [],
      comments: [],
      reactions: [],
      roundPicks: [],
    });

    expect(payload.group_albums).toEqual([]);
    expect(payload.album_tags).toEqual({ given: [], received: [] });
    expect(payload.mentions).toEqual({ made: [], received: [] });
    expect(payload.notifications).toEqual([]);
    expect(payload.push).toEqual({ preferences: null, devices: [] });
    expect(payload.discovery_snapshot).toBeNull();
    expect(payload.group_invites_created).toEqual([]);
  });

  it('exports the discovery snapshot or null', () => {
    const baseInput = {
      exportedAt: new Date('2026-12-13T15:00:00.000Z'),
      email: 'nina@ladob.dev',
      profile: null,
      reviews: [],
      topAlbums: [],
      following: [],
      followers: [],
      groupMemberships: [],
      listenQueue: [],
      comments: [],
      reactions: [],
      roundPicks: [],
    };

    const withSnapshot = buildAccountExportPayload({
      ...baseInput,
      discoverySnapshot: {
        computed_at: '2026-12-12T18:00:00.000Z',
        review_count: 14,
        candidates: [{ deezer_album_id: 123, score: 0.92 }],
      },
    });

    expect(withSnapshot.discovery_snapshot).toEqual({
      computed_at: '2026-12-12T18:00:00.000Z',
      review_count: 14,
      candidates: [{ deezer_album_id: 123, score: 0.92 }],
    });

    const withoutSnapshot = buildAccountExportPayload({
      ...baseInput,
      discoverySnapshot: null,
    });

    expect(withoutSnapshot.discovery_snapshot).toBeNull();
  });

  it('exports created invites without the token', () => {
    const payload = buildAccountExportPayload({
      exportedAt: new Date('2026-12-13T15:00:00.000Z'),
      email: 'nina@ladob.dev',
      profile: null,
      reviews: [],
      topAlbums: [],
      following: [],
      followers: [],
      groupMemberships: [],
      listenQueue: [],
      comments: [],
      reactions: [],
      roundPicks: [],
      groupInvitesCreated: [
        {
          id: 'inv-secret-id',
          token: 'segredo',
          group: { id: 'grp-1', name: 'Domingo de Disco' },
          created_at: '2026-12-01T10:00:00.000Z',
          expires_at: '2026-12-08T10:00:00.000Z',
          max_uses: 5,
          uses: 2,
          revoked_at: null,
        } as unknown as {
          group: { id: string; name: string } | null;
          created_at: string;
          expires_at: string | null;
          max_uses: number | null;
          uses: number;
          revoked_at: string | null;
        },
      ],
    });

    expect(payload.group_invites_created).toEqual([
      {
        group: { id: 'grp-1', name: 'Domingo de Disco' },
        created_at: '2026-12-01T10:00:00.000Z',
        expires_at: '2026-12-08T10:00:00.000Z',
        max_uses: 5,
        uses: 2,
        revoked_at: null,
      },
    ]);
    expect('token' in payload.group_invites_created[0]!).toBe(false);
    expect('id' in payload.group_invites_created[0]!).toBe(false);
    expect(JSON.stringify(payload)).not.toContain('segredo');
    expect(JSON.stringify(payload)).not.toContain('"token"');
  });
});
