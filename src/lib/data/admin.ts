import 'server-only';

import { createAdminStatsClient } from '@/lib/supabase/admin';
import {
  ADMIN_USERS_PAGE_SIZE,
  computeAdminPagination,
  parseAdminUsageStats,
  type AdminPagination,
  type AdminUsageStats,
} from '@/lib/domain/admin';

export interface AdminUserRow {
  userId: string;
  displayName: string;
  username: string | null;
  avatarUrl: string | null;
  avatarColor: string;
  createdAt: string;
  lastActivityAt: string | null;
  reviewCount: number;
  groupCount: number;
}

export interface AdminDashboardData {
  stats: AdminUsageStats;
  users: AdminUserRow[];
  pagination: AdminPagination;
}

function mapUserRows(
  rows: ReadonlyArray<{
    user_id: string;
    display_name: string;
    username: string | null;
    avatar_url: string | null;
    avatar_color: string;
    created_at: string;
    last_activity_at: string | null;
    review_count: number | string;
    group_count: number | string;
    total_count: number | string;
  }>,
): { users: AdminUserRow[]; totalCount: number | null } {
  const users: AdminUserRow[] = rows.map((row) => ({
    userId: row.user_id,
    displayName: row.display_name,
    username: row.username?.trim() || null,
    avatarUrl: row.avatar_url?.trim() || null,
    avatarColor: row.avatar_color,
    createdAt: row.created_at,
    lastActivityAt: row.last_activity_at,
    reviewCount: Number(row.review_count) || 0,
    groupCount: Number(row.group_count) || 0,
  }));

  const totalCount = rows.length > 0 ? Number(rows[0]!.total_count) || 0 : null;
  return { users, totalCount };
}

/**
 * Loads aggregated usage metrics and the requested page of users using the service-role client.
 * Callers MUST verify `isAdminUser(session.user.id)` before calling.
 */
export async function getAdminDashboardData(
  requestedPage: number,
): Promise<AdminDashboardData | null> {
  const adminClient = createAdminStatsClient();
  if (!adminClient) {
    return null;
  }

  const initialPage = Math.max(1, Math.trunc(requestedPage) || 1);
  const initialOffset = (initialPage - 1) * ADMIN_USERS_PAGE_SIZE;

  const [statsRes, usersRes] = await Promise.all([
    adminClient.rpc('admin_usage_stats'),
    adminClient.rpc('admin_list_users', {
      page_size: ADMIN_USERS_PAGE_SIZE,
      page_offset: initialOffset,
    }),
  ]);

  if (statsRes.error || usersRes.error) {
    return null;
  }

  const stats = parseAdminUsageStats(statsRes.data);
  if (!stats) {
    return null;
  }

  const initialMapped = mapUserRows(usersRes.data ?? []);
  const totalUsers = initialMapped.totalCount ?? stats.overview.totalUsers;
  const pagination = computeAdminPagination(initialPage, totalUsers, ADMIN_USERS_PAGE_SIZE);

  // If the requested page exceeded the last page, fetch the clamped last page so the list is populated.
  if (pagination.page !== initialPage && totalUsers > 0) {
    const clampedRes = await adminClient.rpc('admin_list_users', {
      page_size: ADMIN_USERS_PAGE_SIZE,
      page_offset: pagination.offset,
    });

    if (clampedRes.error) {
      return null;
    }

    const clampedMapped = mapUserRows(clampedRes.data ?? []);
    return {
      stats,
      users: clampedMapped.users,
      pagination,
    };
  }

  return {
    stats,
    users: initialMapped.users,
    pagination,
  };
}
