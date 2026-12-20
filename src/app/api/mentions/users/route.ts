import { NextResponse, type NextRequest } from 'next/server';
import {
  rankMentionUserCandidates,
  type MentionUserCandidate,
} from '@/lib/domain/mentions';
import { normalizeSearchQuery } from '@/lib/domain/search';
import { createClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

const MAX_RESULTS = 10;

export async function GET(request: NextRequest): Promise<NextResponse> {
  const supabase = await createClient();
  if (!supabase) {
    return NextResponse.json({ users: [] }, { status: 503 });
  }

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return NextResponse.json({ error: 'Não autorizado' }, { status: 401 });
  }

  const rawQuery = request.nextUrl.searchParams.get('q') ?? '';
  const query = normalizeSearchQuery(rawQuery);

  // Fetch people the viewer follows and fellow members across all viewer's groups (RLS-scoped).
  const [followsRes, groupMembersRes] = await Promise.all([
    supabase.from('follows').select('followee_id').eq('follower_id', user.id),
    supabase.from('group_members').select('user_id'),
  ]);

  const followingIds = new Set<string>();
  for (const row of followsRes.data ?? []) {
    if (row.followee_id !== user.id) {
      followingIds.add(row.followee_id);
    }
  }

  const groupMemberIds = new Set<string>();
  for (const row of groupMembersRes.data ?? []) {
    if (row.user_id !== user.id) {
      groupMemberIds.add(row.user_id);
    }
  }

  let candidates: MentionUserCandidate[] = [];

  if (!query) {
    const priorityIds = Array.from(new Set([...followingIds, ...groupMemberIds])).slice(0, 30);
    if (priorityIds.length > 0) {
      const { data: profiles } = await supabase
        .from('profiles')
        .select('id, username, display_name, avatar_url, avatar_color')
        .in('id', priorityIds)
        .not('username', 'is', null);

      candidates = (profiles ?? [])
        .filter((row) => row.id !== user.id && Boolean(row.username))
        .map((row) => ({
          id: row.id,
          username: row.username!,
          displayName: row.display_name,
          avatarUrl: row.avatar_url,
          avatarColor: row.avatar_color,
        }));
    }
  } else {
    const { data: searchRows } = await supabase.rpc('search_profiles', {
      search_query: query,
      max_results: 20,
    });

    candidates = (searchRows ?? [])
      .filter((row) => row.id !== user.id && Boolean(row.username))
      .map((row) => ({
        id: row.id,
        username: row.username,
        displayName: row.display_name,
        avatarUrl: row.avatar_url,
        avatarColor: row.avatar_color,
      }));
  }

  const ranked = rankMentionUserCandidates(candidates, followingIds, groupMemberIds, query).slice(
    0,
    MAX_RESULTS,
  );

  return NextResponse.json(
    { users: ranked },
    {
      headers: {
        'Cache-Control': 'private, no-store',
      },
    },
  );
}
