export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  public: {
    Tables: {
      album_genres: {
        Row: {
          album_id: string;
          genre_id: string;
          weight: number;
        };
        ComputedFields: never;
        Insert: {
          album_id: string;
          genre_id: string;
          weight?: number;
        };
        Update: {
          album_id?: string;
          genre_id?: string;
          weight?: number;
        };
        Relationships: [
          {
            foreignKeyName: 'album_genres_album_id_fkey';
            columns: ['album_id'];
            isOneToOne: false;
            referencedRelation: 'album_review_stats';
            referencedColumns: ['album_id'];
          },
          {
            foreignKeyName: 'album_genres_album_id_fkey';
            columns: ['album_id'];
            isOneToOne: false;
            referencedRelation: 'albums';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'album_genres_genre_id_fkey';
            columns: ['genre_id'];
            isOneToOne: false;
            referencedRelation: 'genres';
            referencedColumns: ['id'];
          },
        ];
      };
      albums: {
        Row: {
          artist: string;
          cover_url: string | null;
          created_at: string;
          deezer_artist_id: number | null;
          deezer_id: number;
          deezer_url: string | null;
          id: string;
          musicbrainz_checked_at: string | null;
          musicbrainz_release_group_id: string | null;
          original_year: number | null;
          title: string;
          track_count: number;
          year: number | null;
        };
        ComputedFields: never;
        Insert: {
          artist: string;
          cover_url?: string | null;
          created_at?: string;
          deezer_artist_id?: number | null;
          deezer_id: number;
          deezer_url?: string | null;
          id?: string;
          musicbrainz_checked_at?: string | null;
          musicbrainz_release_group_id?: string | null;
          original_year?: number | null;
          title: string;
          track_count?: number;
          year?: number | null;
        };
        Update: {
          artist?: string;
          cover_url?: string | null;
          created_at?: string;
          deezer_artist_id?: number | null;
          deezer_id?: number;
          deezer_url?: string | null;
          id?: string;
          musicbrainz_checked_at?: string | null;
          musicbrainz_release_group_id?: string | null;
          original_year?: number | null;
          title?: string;
          track_count?: number;
          year?: number | null;
        };
        Relationships: [];
      };
      artist_catalogs: {
        Row: {
          attempted_at: string;
          deezer_artist_id: number;
          fetched_at: string | null;
          musicbrainz_artist_id: string | null;
          releases: NonNullable<Json>;
          status: string;
        };
        ComputedFields: never;
        Insert: {
          attempted_at?: string;
          deezer_artist_id: number;
          fetched_at?: string | null;
          musicbrainz_artist_id?: string | null;
          releases?: NonNullable<Json>;
          status: string;
        };
        Update: {
          attempted_at?: string;
          deezer_artist_id?: number;
          fetched_at?: string | null;
          musicbrainz_artist_id?: string | null;
          releases?: NonNullable<Json>;
          status?: string;
        };
        Relationships: [];
      };
      comments: {
        Row: {
          body: string;
          created_at: string;
          edited_at: string | null;
          group_id: string;
          id: string;
          review_id: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          body: string;
          created_at?: string;
          edited_at?: string | null;
          group_id: string;
          id?: string;
          review_id: string;
          user_id: string;
        };
        Update: {
          body?: string;
          created_at?: string;
          edited_at?: string | null;
          group_id?: string;
          id?: string;
          review_id?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'comments_group_id_fkey';
            columns: ['group_id'];
            isOneToOne: false;
            referencedRelation: 'groups';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'comments_review_id_fkey';
            columns: ['review_id'];
            isOneToOne: false;
            referencedRelation: 'reviews';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'comments_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profile_follow_counts';
            referencedColumns: ['profile_id'];
          },
          {
            foreignKeyName: 'comments_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profile_review_stats';
            referencedColumns: ['user_id'];
          },
          {
            foreignKeyName: 'comments_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      discovery_feedback: {
        Row: {
          created_at: string;
          deezer_album_id: number;
          deezer_artist_id: number | null;
          kind: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          deezer_album_id: number;
          deezer_artist_id?: number | null;
          kind: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          deezer_album_id?: number;
          deezer_artist_id?: number | null;
          kind?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'discovery_feedback_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profile_follow_counts';
            referencedColumns: ['profile_id'];
          },
          {
            foreignKeyName: 'discovery_feedback_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profile_review_stats';
            referencedColumns: ['user_id'];
          },
          {
            foreignKeyName: 'discovery_feedback_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      discovery_snapshots: {
        Row: {
          candidates: NonNullable<Json>;
          computed_at: string;
          review_count: number;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          candidates: NonNullable<Json>;
          computed_at?: string;
          review_count: number;
          user_id: string;
        };
        Update: {
          candidates?: NonNullable<Json>;
          computed_at?: string;
          review_count?: number;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'discovery_snapshots_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: true;
            referencedRelation: 'profile_follow_counts';
            referencedColumns: ['profile_id'];
          },
          {
            foreignKeyName: 'discovery_snapshots_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: true;
            referencedRelation: 'profile_review_stats';
            referencedColumns: ['user_id'];
          },
          {
            foreignKeyName: 'discovery_snapshots_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: true;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      follows: {
        Row: {
          created_at: string;
          followee_id: string;
          follower_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          followee_id: string;
          follower_id: string;
        };
        Update: {
          created_at?: string;
          followee_id?: string;
          follower_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'follows_followee_id_fkey';
            columns: ['followee_id'];
            isOneToOne: false;
            referencedRelation: 'profile_follow_counts';
            referencedColumns: ['profile_id'];
          },
          {
            foreignKeyName: 'follows_followee_id_fkey';
            columns: ['followee_id'];
            isOneToOne: false;
            referencedRelation: 'profile_review_stats';
            referencedColumns: ['user_id'];
          },
          {
            foreignKeyName: 'follows_followee_id_fkey';
            columns: ['followee_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'follows_follower_id_fkey';
            columns: ['follower_id'];
            isOneToOne: false;
            referencedRelation: 'profile_follow_counts';
            referencedColumns: ['profile_id'];
          },
          {
            foreignKeyName: 'follows_follower_id_fkey';
            columns: ['follower_id'];
            isOneToOne: false;
            referencedRelation: 'profile_review_stats';
            referencedColumns: ['user_id'];
          },
          {
            foreignKeyName: 'follows_follower_id_fkey';
            columns: ['follower_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      genres: {
        Row: {
          id: string;
          name: string;
          parent_id: string | null;
          slug: string;
          source: string;
        };
        ComputedFields: never;
        Insert: {
          id?: string;
          name: string;
          parent_id?: string | null;
          slug: string;
          source: string;
        };
        Update: {
          id?: string;
          name?: string;
          parent_id?: string | null;
          slug?: string;
          source?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'genres_parent_id_fkey';
            columns: ['parent_id'];
            isOneToOne: false;
            referencedRelation: 'genres';
            referencedColumns: ['id'];
          },
        ];
      };
      group_album_tags: {
        Row: {
          album_id: string;
          created_at: string;
          group_id: string;
          tagged_by: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          album_id: string;
          created_at?: string;
          group_id: string;
          tagged_by: string;
          user_id: string;
        };
        Update: {
          album_id?: string;
          created_at?: string;
          group_id?: string;
          tagged_by?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'group_album_tags_group_album_fkey';
            columns: ['group_id', 'album_id'];
            isOneToOne: false;
            referencedRelation: 'group_album_stats';
            referencedColumns: ['group_id', 'album_id'];
          },
          {
            foreignKeyName: 'group_album_tags_group_album_fkey';
            columns: ['group_id', 'album_id'];
            isOneToOne: false;
            referencedRelation: 'group_albums';
            referencedColumns: ['group_id', 'album_id'];
          },
          {
            foreignKeyName: 'group_album_tags_member_fkey';
            columns: ['group_id', 'user_id'];
            isOneToOne: false;
            referencedRelation: 'group_members';
            referencedColumns: ['group_id', 'user_id'];
          },
          {
            foreignKeyName: 'group_album_tags_tagged_by_fkey';
            columns: ['tagged_by'];
            isOneToOne: false;
            referencedRelation: 'profile_follow_counts';
            referencedColumns: ['profile_id'];
          },
          {
            foreignKeyName: 'group_album_tags_tagged_by_fkey';
            columns: ['tagged_by'];
            isOneToOne: false;
            referencedRelation: 'profile_review_stats';
            referencedColumns: ['user_id'];
          },
          {
            foreignKeyName: 'group_album_tags_tagged_by_fkey';
            columns: ['tagged_by'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      group_albums: {
        Row: {
          added_at: string;
          added_by: string | null;
          album_id: string;
          group_id: string;
          note: string | null;
        };
        ComputedFields: never;
        Insert: {
          added_at?: string;
          added_by?: string | null;
          album_id: string;
          group_id: string;
          note?: string | null;
        };
        Update: {
          added_at?: string;
          added_by?: string | null;
          album_id?: string;
          group_id?: string;
          note?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'group_albums_added_by_fkey';
            columns: ['added_by'];
            isOneToOne: false;
            referencedRelation: 'profile_follow_counts';
            referencedColumns: ['profile_id'];
          },
          {
            foreignKeyName: 'group_albums_added_by_fkey';
            columns: ['added_by'];
            isOneToOne: false;
            referencedRelation: 'profile_review_stats';
            referencedColumns: ['user_id'];
          },
          {
            foreignKeyName: 'group_albums_added_by_fkey';
            columns: ['added_by'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'group_albums_album_id_fkey';
            columns: ['album_id'];
            isOneToOne: false;
            referencedRelation: 'album_review_stats';
            referencedColumns: ['album_id'];
          },
          {
            foreignKeyName: 'group_albums_album_id_fkey';
            columns: ['album_id'];
            isOneToOne: false;
            referencedRelation: 'albums';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'group_albums_group_id_fkey';
            columns: ['group_id'];
            isOneToOne: false;
            referencedRelation: 'groups';
            referencedColumns: ['id'];
          },
        ];
      };
      group_invites: {
        Row: {
          created_at: string;
          created_by: string | null;
          expires_at: string;
          group_id: string;
          id: string;
          max_uses: number;
          revoked_at: string | null;
          token: string;
          uses: number;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          created_by?: string | null;
          expires_at?: string;
          group_id: string;
          id?: string;
          max_uses?: number;
          revoked_at?: string | null;
          token?: string;
          uses?: number;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          expires_at?: string;
          group_id?: string;
          id?: string;
          max_uses?: number;
          revoked_at?: string | null;
          token?: string;
          uses?: number;
        };
        Relationships: [
          {
            foreignKeyName: 'group_invites_created_by_fkey';
            columns: ['created_by'];
            isOneToOne: false;
            referencedRelation: 'profile_follow_counts';
            referencedColumns: ['profile_id'];
          },
          {
            foreignKeyName: 'group_invites_created_by_fkey';
            columns: ['created_by'];
            isOneToOne: false;
            referencedRelation: 'profile_review_stats';
            referencedColumns: ['user_id'];
          },
          {
            foreignKeyName: 'group_invites_created_by_fkey';
            columns: ['created_by'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'group_invites_group_id_fkey';
            columns: ['group_id'];
            isOneToOne: false;
            referencedRelation: 'groups';
            referencedColumns: ['id'];
          },
        ];
      };
      group_members: {
        Row: {
          group_id: string;
          joined_at: string;
          role: string;
          rotation_order: number;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          group_id: string;
          joined_at?: string;
          role?: string;
          rotation_order: number;
          user_id: string;
        };
        Update: {
          group_id?: string;
          joined_at?: string;
          role?: string;
          rotation_order?: number;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'group_members_group_id_fkey';
            columns: ['group_id'];
            isOneToOne: false;
            referencedRelation: 'groups';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'group_members_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profile_follow_counts';
            referencedColumns: ['profile_id'];
          },
          {
            foreignKeyName: 'group_members_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profile_review_stats';
            referencedColumns: ['user_id'];
          },
          {
            foreignKeyName: 'group_members_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      groups: {
        Row: {
          created_at: string;
          id: string;
          name: string;
          owner_id: string;
          picker_timeout_hours: number;
          round_duration_days: number;
          rounds_enabled: boolean;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          name: string;
          owner_id: string;
          picker_timeout_hours?: number;
          round_duration_days?: number;
          rounds_enabled?: boolean;
        };
        Update: {
          created_at?: string;
          id?: string;
          name?: string;
          owner_id?: string;
          picker_timeout_hours?: number;
          round_duration_days?: number;
          rounds_enabled?: boolean;
        };
        Relationships: [
          {
            foreignKeyName: 'groups_owner_id_fkey';
            columns: ['owner_id'];
            isOneToOne: false;
            referencedRelation: 'profile_follow_counts';
            referencedColumns: ['profile_id'];
          },
          {
            foreignKeyName: 'groups_owner_id_fkey';
            columns: ['owner_id'];
            isOneToOne: false;
            referencedRelation: 'profile_review_stats';
            referencedColumns: ['user_id'];
          },
          {
            foreignKeyName: 'groups_owner_id_fkey';
            columns: ['owner_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      listen_queue: {
        Row: {
          added_at: string;
          album_id: string;
          recommended_by: string | null;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          added_at?: string;
          album_id: string;
          recommended_by?: string | null;
          user_id: string;
        };
        Update: {
          added_at?: string;
          album_id?: string;
          recommended_by?: string | null;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'listen_queue_album_id_fkey';
            columns: ['album_id'];
            isOneToOne: false;
            referencedRelation: 'album_review_stats';
            referencedColumns: ['album_id'];
          },
          {
            foreignKeyName: 'listen_queue_album_id_fkey';
            columns: ['album_id'];
            isOneToOne: false;
            referencedRelation: 'albums';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'listen_queue_recommended_by_fkey';
            columns: ['recommended_by'];
            isOneToOne: false;
            referencedRelation: 'profile_follow_counts';
            referencedColumns: ['profile_id'];
          },
          {
            foreignKeyName: 'listen_queue_recommended_by_fkey';
            columns: ['recommended_by'];
            isOneToOne: false;
            referencedRelation: 'profile_review_stats';
            referencedColumns: ['user_id'];
          },
          {
            foreignKeyName: 'listen_queue_recommended_by_fkey';
            columns: ['recommended_by'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'listen_queue_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profile_follow_counts';
            referencedColumns: ['profile_id'];
          },
          {
            foreignKeyName: 'listen_queue_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profile_review_stats';
            referencedColumns: ['user_id'];
          },
          {
            foreignKeyName: 'listen_queue_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      notifications: {
        Row: {
          created_at: string;
          dedupe_key: string;
          id: string;
          kind: string;
          payload: NonNullable<Json>;
          read_at: string | null;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          dedupe_key: string;
          id?: string;
          kind: string;
          payload?: NonNullable<Json>;
          read_at?: string | null;
          user_id: string;
        };
        Update: {
          created_at?: string;
          dedupe_key?: string;
          id?: string;
          kind?: string;
          payload?: NonNullable<Json>;
          read_at?: string | null;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'notifications_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profile_follow_counts';
            referencedColumns: ['profile_id'];
          },
          {
            foreignKeyName: 'notifications_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profile_review_stats';
            referencedColumns: ['user_id'];
          },
          {
            foreignKeyName: 'notifications_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      profile_top_albums: {
        Row: {
          album_id: string;
          created_at: string;
          position: number;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          album_id: string;
          created_at?: string;
          position: number;
          user_id: string;
        };
        Update: {
          album_id?: string;
          created_at?: string;
          position?: number;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'profile_top_albums_album_id_fkey';
            columns: ['album_id'];
            isOneToOne: false;
            referencedRelation: 'album_review_stats';
            referencedColumns: ['album_id'];
          },
          {
            foreignKeyName: 'profile_top_albums_album_id_fkey';
            columns: ['album_id'];
            isOneToOne: false;
            referencedRelation: 'albums';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'profile_top_albums_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profile_follow_counts';
            referencedColumns: ['profile_id'];
          },
          {
            foreignKeyName: 'profile_top_albums_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profile_review_stats';
            referencedColumns: ['user_id'];
          },
          {
            foreignKeyName: 'profile_top_albums_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      profile_top_tracks: {
        Row: {
          album_id: string;
          created_at: string;
          position: number;
          track_id: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          album_id: string;
          created_at?: string;
          position: number;
          track_id: string;
          user_id: string;
        };
        Update: {
          album_id?: string;
          created_at?: string;
          position?: number;
          track_id?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'profile_top_tracks_album_id_fkey';
            columns: ['album_id'];
            isOneToOne: false;
            referencedRelation: 'album_review_stats';
            referencedColumns: ['album_id'];
          },
          {
            foreignKeyName: 'profile_top_tracks_album_id_fkey';
            columns: ['album_id'];
            isOneToOne: false;
            referencedRelation: 'albums';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'profile_top_tracks_track_same_album_fkey';
            columns: ['track_id', 'album_id'];
            isOneToOne: false;
            referencedRelation: 'tracks';
            referencedColumns: ['id', 'album_id'];
          },
          {
            foreignKeyName: 'profile_top_tracks_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profile_follow_counts';
            referencedColumns: ['profile_id'];
          },
          {
            foreignKeyName: 'profile_top_tracks_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profile_review_stats';
            referencedColumns: ['user_id'];
          },
          {
            foreignKeyName: 'profile_top_tracks_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      profiles: {
        Row: {
          avatar_color: string;
          avatar_url: string | null;
          banner_album_id: string | null;
          banner_color: string | null;
          banner_mode: string;
          banner_pattern: string;
          banner_photo_path: string | null;
          bio: string | null;
          created_at: string;
          display_name: string;
          hidden_sections: string[];
          id: string;
          is_public: boolean;
          locale: string | null;
          now_playing_album_id: string | null;
          now_playing_set_at: string | null;
          pinned_review_id: string | null;
          section_order: string[];
          top_albums_mode: string;
          top_albums_size: number;
          top_tracks_mode: string;
          updated_at: string;
          username: string | null;
        };
        ComputedFields: never;
        Insert: {
          avatar_color?: string;
          avatar_url?: string | null;
          banner_album_id?: string | null;
          banner_color?: string | null;
          banner_mode?: string;
          banner_pattern?: string;
          banner_photo_path?: string | null;
          bio?: string | null;
          created_at?: string;
          display_name?: string;
          hidden_sections?: string[];
          id: string;
          is_public?: boolean;
          locale?: string | null;
          now_playing_album_id?: string | null;
          now_playing_set_at?: string | null;
          pinned_review_id?: string | null;
          section_order?: string[];
          top_albums_mode?: string;
          top_albums_size?: number;
          top_tracks_mode?: string;
          updated_at?: string;
          username?: string | null;
        };
        Update: {
          avatar_color?: string;
          avatar_url?: string | null;
          banner_album_id?: string | null;
          banner_color?: string | null;
          banner_mode?: string;
          banner_pattern?: string;
          banner_photo_path?: string | null;
          bio?: string | null;
          created_at?: string;
          display_name?: string;
          hidden_sections?: string[];
          id?: string;
          is_public?: boolean;
          locale?: string | null;
          now_playing_album_id?: string | null;
          now_playing_set_at?: string | null;
          pinned_review_id?: string | null;
          section_order?: string[];
          top_albums_mode?: string;
          top_albums_size?: number;
          top_tracks_mode?: string;
          updated_at?: string;
          username?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'profiles_banner_album_id_fkey';
            columns: ['banner_album_id'];
            isOneToOne: false;
            referencedRelation: 'album_review_stats';
            referencedColumns: ['album_id'];
          },
          {
            foreignKeyName: 'profiles_banner_album_id_fkey';
            columns: ['banner_album_id'];
            isOneToOne: false;
            referencedRelation: 'albums';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'profiles_now_playing_album_id_fkey';
            columns: ['now_playing_album_id'];
            isOneToOne: false;
            referencedRelation: 'album_review_stats';
            referencedColumns: ['album_id'];
          },
          {
            foreignKeyName: 'profiles_now_playing_album_id_fkey';
            columns: ['now_playing_album_id'];
            isOneToOne: false;
            referencedRelation: 'albums';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'profiles_pinned_review_id_fkey';
            columns: ['pinned_review_id'];
            isOneToOne: false;
            referencedRelation: 'reviews';
            referencedColumns: ['id'];
          },
        ];
      };
      push_preferences: {
        Row: {
          disabled_kinds: string[];
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          disabled_kinds?: string[];
          updated_at?: string;
          user_id: string;
        };
        Update: {
          disabled_kinds?: string[];
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'push_preferences_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: true;
            referencedRelation: 'profile_follow_counts';
            referencedColumns: ['profile_id'];
          },
          {
            foreignKeyName: 'push_preferences_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: true;
            referencedRelation: 'profile_review_stats';
            referencedColumns: ['user_id'];
          },
          {
            foreignKeyName: 'push_preferences_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: true;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      push_subscriptions: {
        Row: {
          auth: string;
          created_at: string;
          endpoint: string;
          id: string;
          last_success_at: string | null;
          p256dh: string;
          user_agent: string | null;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          auth: string;
          created_at?: string;
          endpoint: string;
          id?: string;
          last_success_at?: string | null;
          p256dh: string;
          user_agent?: string | null;
          user_id: string;
        };
        Update: {
          auth?: string;
          created_at?: string;
          endpoint?: string;
          id?: string;
          last_success_at?: string | null;
          p256dh?: string;
          user_agent?: string | null;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'push_subscriptions_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profile_follow_counts';
            referencedColumns: ['profile_id'];
          },
          {
            foreignKeyName: 'push_subscriptions_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profile_review_stats';
            referencedColumns: ['user_id'];
          },
          {
            foreignKeyName: 'push_subscriptions_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      reactions: {
        Row: {
          created_at: string;
          group_id: string;
          kind: string;
          review_id: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          group_id: string;
          kind: string;
          review_id: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          group_id?: string;
          kind?: string;
          review_id?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'reactions_group_id_fkey';
            columns: ['group_id'];
            isOneToOne: false;
            referencedRelation: 'groups';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'reactions_review_id_fkey';
            columns: ['review_id'];
            isOneToOne: false;
            referencedRelation: 'reviews';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'reactions_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profile_follow_counts';
            referencedColumns: ['profile_id'];
          },
          {
            foreignKeyName: 'reactions_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profile_review_stats';
            referencedColumns: ['user_id'];
          },
          {
            foreignKeyName: 'reactions_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      review_mentions: {
        Row: {
          created_at: string;
          mentioned_user_id: string;
          notified_at: string | null;
          review_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          mentioned_user_id: string;
          notified_at?: string | null;
          review_id: string;
        };
        Update: {
          created_at?: string;
          mentioned_user_id?: string;
          notified_at?: string | null;
          review_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'review_mentions_mentioned_user_id_fkey';
            columns: ['mentioned_user_id'];
            isOneToOne: false;
            referencedRelation: 'profile_follow_counts';
            referencedColumns: ['profile_id'];
          },
          {
            foreignKeyName: 'review_mentions_mentioned_user_id_fkey';
            columns: ['mentioned_user_id'];
            isOneToOne: false;
            referencedRelation: 'profile_review_stats';
            referencedColumns: ['user_id'];
          },
          {
            foreignKeyName: 'review_mentions_mentioned_user_id_fkey';
            columns: ['mentioned_user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'review_mentions_review_id_fkey';
            columns: ['review_id'];
            isOneToOne: false;
            referencedRelation: 'reviews';
            referencedColumns: ['id'];
          },
        ];
      };
      review_tags: {
        Row: {
          review_id: string;
          tag: string;
        };
        ComputedFields: never;
        Insert: {
          review_id: string;
          tag: string;
        };
        Update: {
          review_id?: string;
          tag?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'review_tags_review_id_fkey';
            columns: ['review_id'];
            isOneToOne: false;
            referencedRelation: 'reviews';
            referencedColumns: ['id'];
          },
        ];
      };
      reviews: {
        Row: {
          album_id: string;
          body: string | null;
          created_at: string;
          favorite_track_id: string | null;
          id: string;
          score: number;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          album_id: string;
          body?: string | null;
          created_at?: string;
          favorite_track_id?: string | null;
          id?: string;
          score: number;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          album_id?: string;
          body?: string | null;
          created_at?: string;
          favorite_track_id?: string | null;
          id?: string;
          score?: number;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'reviews_album_id_fkey';
            columns: ['album_id'];
            isOneToOne: false;
            referencedRelation: 'album_review_stats';
            referencedColumns: ['album_id'];
          },
          {
            foreignKeyName: 'reviews_album_id_fkey';
            columns: ['album_id'];
            isOneToOne: false;
            referencedRelation: 'albums';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'reviews_favorite_track_same_album_fkey';
            columns: ['favorite_track_id', 'album_id'];
            isOneToOne: false;
            referencedRelation: 'tracks';
            referencedColumns: ['id', 'album_id'];
          },
          {
            foreignKeyName: 'reviews_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profile_follow_counts';
            referencedColumns: ['profile_id'];
          },
          {
            foreignKeyName: 'reviews_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profile_review_stats';
            referencedColumns: ['user_id'];
          },
          {
            foreignKeyName: 'reviews_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      rounds: {
        Row: {
          album_id: string | null;
          all_rated_at: string | null;
          closed_early_by: string | null;
          closes_at: string | null;
          created_at: string;
          group_id: string;
          id: string;
          number: number;
          opens_at: string | null;
          picker_deadline: string;
          picker_id: string | null;
          picker_rotation_order: number | null;
        };
        ComputedFields: never;
        Insert: {
          album_id?: string | null;
          all_rated_at?: string | null;
          closed_early_by?: string | null;
          closes_at?: string | null;
          created_at?: string;
          group_id: string;
          id?: string;
          number: number;
          opens_at?: string | null;
          picker_deadline: string;
          picker_id?: string | null;
          picker_rotation_order?: number | null;
        };
        Update: {
          album_id?: string | null;
          all_rated_at?: string | null;
          closed_early_by?: string | null;
          closes_at?: string | null;
          created_at?: string;
          group_id?: string;
          id?: string;
          number?: number;
          opens_at?: string | null;
          picker_deadline?: string;
          picker_id?: string | null;
          picker_rotation_order?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: 'rounds_album_id_fkey';
            columns: ['album_id'];
            isOneToOne: false;
            referencedRelation: 'album_review_stats';
            referencedColumns: ['album_id'];
          },
          {
            foreignKeyName: 'rounds_album_id_fkey';
            columns: ['album_id'];
            isOneToOne: false;
            referencedRelation: 'albums';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'rounds_closed_early_by_fkey';
            columns: ['closed_early_by'];
            isOneToOne: false;
            referencedRelation: 'profile_follow_counts';
            referencedColumns: ['profile_id'];
          },
          {
            foreignKeyName: 'rounds_closed_early_by_fkey';
            columns: ['closed_early_by'];
            isOneToOne: false;
            referencedRelation: 'profile_review_stats';
            referencedColumns: ['user_id'];
          },
          {
            foreignKeyName: 'rounds_closed_early_by_fkey';
            columns: ['closed_early_by'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'rounds_group_id_fkey';
            columns: ['group_id'];
            isOneToOne: false;
            referencedRelation: 'groups';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'rounds_picker_id_fkey';
            columns: ['picker_id'];
            isOneToOne: false;
            referencedRelation: 'profile_follow_counts';
            referencedColumns: ['profile_id'];
          },
          {
            foreignKeyName: 'rounds_picker_id_fkey';
            columns: ['picker_id'];
            isOneToOne: false;
            referencedRelation: 'profile_review_stats';
            referencedColumns: ['user_id'];
          },
          {
            foreignKeyName: 'rounds_picker_id_fkey';
            columns: ['picker_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      track_ratings: {
        Row: {
          album_id: string;
          created_at: string;
          score: number;
          track_id: string;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          album_id: string;
          created_at?: string;
          score: number;
          track_id: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          album_id?: string;
          created_at?: string;
          score?: number;
          track_id?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'track_ratings_album_id_fkey';
            columns: ['album_id'];
            isOneToOne: false;
            referencedRelation: 'album_review_stats';
            referencedColumns: ['album_id'];
          },
          {
            foreignKeyName: 'track_ratings_album_id_fkey';
            columns: ['album_id'];
            isOneToOne: false;
            referencedRelation: 'albums';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'track_ratings_track_same_album_fkey';
            columns: ['track_id', 'album_id'];
            isOneToOne: false;
            referencedRelation: 'tracks';
            referencedColumns: ['id', 'album_id'];
          },
          {
            foreignKeyName: 'track_ratings_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profile_follow_counts';
            referencedColumns: ['profile_id'];
          },
          {
            foreignKeyName: 'track_ratings_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profile_review_stats';
            referencedColumns: ['user_id'];
          },
          {
            foreignKeyName: 'track_ratings_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      tracks: {
        Row: {
          album_id: string;
          deezer_id: number | null;
          disc_number: number;
          duration_s: number | null;
          id: string;
          position: number;
          title: string;
        };
        ComputedFields: never;
        Insert: {
          album_id: string;
          deezer_id?: number | null;
          disc_number?: number;
          duration_s?: number | null;
          id?: string;
          position: number;
          title: string;
        };
        Update: {
          album_id?: string;
          deezer_id?: number | null;
          disc_number?: number;
          duration_s?: number | null;
          id?: string;
          position?: number;
          title?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'tracks_album_id_fkey';
            columns: ['album_id'];
            isOneToOne: false;
            referencedRelation: 'album_review_stats';
            referencedColumns: ['album_id'];
          },
          {
            foreignKeyName: 'tracks_album_id_fkey';
            columns: ['album_id'];
            isOneToOne: false;
            referencedRelation: 'albums';
            referencedColumns: ['id'];
          },
        ];
      };
    };
    Views: {
      album_review_stats: {
        Row: {
          album_id: string;
          average_score: number | null;
          review_count: number | null;
        };
        ComputedFields: never;
        Relationships: [];
      };
      group_album_stats: {
        Row: {
          added_at: string;
          added_by: string | null;
          added_by_display_name: string | null;
          added_by_username: string | null;
          album_id: string;
          artist: string;
          average_score: number | null;
          cover_url: string | null;
          deezer_id: number;
          group_id: string;
          member_count: number | null;
          note: string | null;
          rated_count: number | null;
          title: string;
          viewer_score: number | null;
          year: number | null;
        };
        ComputedFields: never;
        Relationships: [
          {
            foreignKeyName: 'group_albums_added_by_fkey';
            columns: ['added_by'];
            isOneToOne: false;
            referencedRelation: 'profile_follow_counts';
            referencedColumns: ['profile_id'];
          },
          {
            foreignKeyName: 'group_albums_added_by_fkey';
            columns: ['added_by'];
            isOneToOne: false;
            referencedRelation: 'profile_review_stats';
            referencedColumns: ['user_id'];
          },
          {
            foreignKeyName: 'group_albums_added_by_fkey';
            columns: ['added_by'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'group_albums_album_id_fkey';
            columns: ['album_id'];
            isOneToOne: false;
            referencedRelation: 'album_review_stats';
            referencedColumns: ['album_id'];
          },
          {
            foreignKeyName: 'group_albums_album_id_fkey';
            columns: ['album_id'];
            isOneToOne: false;
            referencedRelation: 'albums';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'group_albums_group_id_fkey';
            columns: ['group_id'];
            isOneToOne: false;
            referencedRelation: 'groups';
            referencedColumns: ['id'];
          },
        ];
      };
      profile_follow_counts: {
        Row: {
          followers_count: number | null;
          following_count: number | null;
          profile_id: string;
        };
        ComputedFields: never;
        Insert: {
          followers_count?: never;
          following_count?: never;
          profile_id?: string | null;
        };
        Update: {
          followers_count?: never;
          following_count?: never;
          profile_id?: string | null;
        };
        Relationships: [];
      };
      profile_review_stats: {
        Row: {
          average_score: number | null;
          review_count: number | null;
          user_id: string;
        };
        ComputedFields: never;
        Relationships: [];
      };
      profile_score_distribution: {
        Row: {
          review_count: number | null;
          score: number;
          user_id: string;
        };
        ComputedFields: never;
        Relationships: [
          {
            foreignKeyName: 'reviews_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profile_follow_counts';
            referencedColumns: ['profile_id'];
          },
          {
            foreignKeyName: 'reviews_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profile_review_stats';
            referencedColumns: ['user_id'];
          },
          {
            foreignKeyName: 'reviews_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
    };
    Functions: {
      _advance_group_rounds_locked: { Args: { p_group_id: string }; Returns: string };
      _deliver_all_visible_pending_mentions: { Args: Record<PropertyKey, never>; Returns: number };
      _deliver_pending_mentions_for_album: { Args: { p_album_id: string }; Returns: number };
      _deliver_review_mention_notification: {
        Args: { p_mentioned_user_id: string; p_review_id: string };
        Returns: boolean;
      };
      _is_review_visible_to_internal: {
        Args: { p_album_id: string; p_author_id: string; p_reader_id: string };
        Returns: boolean;
      };
      _notify_round_revealed: { Args: { p_round_id: string }; Returns: number };
      accept_invite: {
        Args: { token: string };
        Returns: {
          already_member: boolean;
          error_code: string;
          group_id: string;
        }[];
      };
      admin_list_users: {
        Args: { page_offset?: number; page_size?: number };
        Returns: {
          avatar_color: string;
          avatar_url: string;
          created_at: string;
          display_name: string;
          group_count: number;
          last_activity_at: string;
          review_count: number;
          total_count: number;
          user_id: string;
          username: string;
        }[];
      };
      admin_usage_stats: { Args: Record<PropertyKey, never>; Returns: Json };
      advance_all_rounds: { Args: Record<PropertyKey, never>; Returns: number };
      advance_group_rounds: { Args: { group_id: string }; Returns: string };
      album_group_comparison: {
        Args: { target_album_id: string; target_group_id: string };
        Returns: {
          avatar_color: string;
          avatar_url: string;
          body: string;
          created_at: string;
          display_name: string;
          favorite_track_title: string;
          group_mean: number;
          group_stddev: number;
          member_count: number;
          rating_count: number;
          review_id: string;
          score: number;
          tags: string[];
          user_id: string;
          username: string;
        }[];
      };
      close_round_early: { Args: { target_round_id: string }; Returns: undefined };
      create_group: { Args: { name: string }; Returns: string };
      delete_own_account: { Args: Record<PropertyKey, never>; Returns: undefined };
      genre_profile: {
        Args: { target_user_id: string };
        Returns: {
          affinity: number;
          album_count: number;
          avg_score: number;
          genre_id: string;
          name: string;
          slug: string;
          source: string;
        }[];
      };
      group_match_ranking: {
        Args: { target_group_id: string };
        Returns: {
          common_count: number;
          confidence: string;
          final_match: number;
          mean_abs_diff: number;
          user_a_avatar_color: string;
          user_a_avatar_url: string;
          user_a_display_name: string;
          user_a_id: string;
          user_a_username: string;
          user_b_avatar_color: string;
          user_b_avatar_url: string;
          user_b_display_name: string;
          user_b_id: string;
          user_b_username: string;
        }[];
      };
      group_polemica: {
        Args: { target_group_id: string };
        Returns: {
          album_artist: string;
          album_cover_url: string;
          album_id: string;
          album_title: string;
          album_year: number;
          max_display_name: string;
          max_score: number;
          max_user_id: string;
          max_username: string;
          mean_score: number;
          min_display_name: string;
          min_score: number;
          min_user_id: string;
          min_username: string;
          rating_count: number;
          spread: number;
          stddev: number;
        }[];
      };
      group_retrospective: {
        Args: { period_key?: string; ref_time?: string; target_group_id: string };
        Returns: {
          average_score: number;
          best_album: Json;
          most_active_member: Json;
          normalized_period: string;
          period_end: string;
          period_start: string;
          polemica: Json;
          review_count: number;
          round_results: Json;
          score_distribution: Json;
          top_genres: Json;
          worst_album: Json;
        }[];
      };
      group_season_awards: {
        Args: { season_end: string; season_start: string; target_group_id: string };
        Returns: {
          award_key: string;
          metric_value: number;
          sample_count: number;
          winner_avatar_color: string;
          winner_avatar_url: string;
          winner_display_name: string;
          winner_user_id: string;
          winner_username: string;
        }[];
      };
      home_feed: {
        Args: {
          cursor_created_at?: string;
          cursor_id?: string;
          feed_tab?: string;
          page_limit?: number;
        };
        Returns: {
          album_artist: string;
          album_cover_url: string;
          album_id: string;
          album_title: string;
          album_year: number;
          author_avatar_color: string;
          author_avatar_url: string;
          author_display_name: string;
          author_id: string;
          author_username: string;
          body: string;
          created_at: string;
          group_id: string;
          group_name: string;
          kind: string;
          review_id: string;
          score: number;
          tags: string[];
          top_track_score: number;
          top_track_title: string;
          track_count: number;
        }[];
      };
      is_group_admin: { Args: { group_id: string }; Returns: boolean };
      is_group_member: { Args: { group_id: string }; Returns: boolean };
      is_group_owner: { Args: { group_id: string }; Returns: boolean };
      leave_group: { Args: { group_id: string }; Returns: boolean };
      match_between: {
        Args: { u: string; v: string };
        Returns: {
          common_count: number;
          confidence: string;
          final_match: number;
          genre_affinity_only: boolean;
          mean_abs_diff: number;
          s: number;
          s_genero: number;
          s_notas: number;
        }[];
      };
      match_details: {
        Args: { u: string; v: string };
        Returns: {
          agreements: Json;
          clashes: Json;
          common_genres: Json;
          divergent_genres: Json;
        }[];
      };
      match_recommendations: {
        Args: { result_limit?: number };
        Returns: {
          album_artist: string;
          album_cover_url: string;
          album_id: string;
          album_title: string;
          album_year: number;
          common_count: number;
          match_score: number;
          rank_score: number;
          recommender_avatar_color: string;
          recommender_avatar_url: string;
          recommender_display_name: string;
          recommender_id: string;
          recommender_score: number;
          recommender_username: string;
        }[];
      };
      personal_retrospective: {
        Args: { period_key?: string; ref_time?: string };
        Returns: {
          average_score: number;
          best_album: Json;
          normalized_period: string;
          period_end: string;
          period_start: string;
          review_count: number;
          score_distribution: Json;
          top_genres: Json;
          top_match: Json;
          worst_album: Json;
        }[];
      };
      pick_round_album: {
        Args: { album_id: string; round_id: string };
        Returns: {
          closes_at: string;
          group_id: string;
          opens_at: string;
          picked_album_id: string;
          picked_round_id: string;
          round_number: number;
        }[];
      };
      preview_invite: {
        Args: { token: string };
        Returns: {
          already_member: boolean;
          group_name: string;
          invalid_reason: string;
          inviter_avatar_color: string;
          inviter_avatar_url: string;
          inviter_display_name: string;
          is_valid: boolean;
          member_count: number;
        }[];
      };
      remove_member: { Args: { group_id: string; user_id: string }; Returns: undefined };
      reserve_artist_catalog_fetch: { Args: { p_deezer_artist_id: number }; Returns: boolean };
      retrospective_period_bounds: {
        Args: { period_key?: string; ref_time?: string };
        Returns: {
          normalized_period: string;
          period_end: string;
          period_start: string;
        }[];
      };
      review_visible_to: {
        Args: { album_id: string; author_id: string; reader_id: string };
        Returns: boolean;
      };
      round_polemica: {
        Args: { target_round_id: string };
        Returns: {
          album_artist: string;
          album_cover_url: string;
          album_id: string;
          album_title: string;
          album_year: number;
          max_display_name: string;
          max_score: number;
          max_user_id: string;
          max_username: string;
          mean_score: number;
          min_display_name: string;
          min_score: number;
          min_user_id: string;
          min_username: string;
          rating_count: number;
          spread: number;
          stddev: number;
        }[];
      };
      round_progress: {
        Args: { round_id: string };
        Returns: {
          avatar_color: string;
          avatar_url: string;
          display_name: string;
          has_reviewed: boolean;
          rotation_order: number;
          user_id: string;
          username: string;
        }[];
      };
      save_review: {
        Args: {
          p_album_id: string;
          p_body?: string;
          p_favorite_track_id?: string;
          p_score: number;
          p_tags?: string[];
        };
        Returns: {
          is_first: boolean;
          review_id: string;
        }[];
      };
      search_profiles: {
        Args: { max_results?: number; search_query: string };
        Returns: {
          avatar_color: string;
          avatar_url: string;
          bio: string;
          display_name: string;
          id: string;
          username: string;
        }[];
      };
      send_round_reminders: { Args: Record<PropertyKey, never>; Returns: number };
      send_weekly_retro_notifications: { Args: { ref_time?: string }; Returns: number };
      set_member_role: {
        Args: { group_id: string; role: string; user_id: string };
        Returns: undefined;
      };
      smoothed_mean: { Args: { target_user_id: string }; Returns: number };
      start_rounds: { Args: { group_id: string }; Returns: string };
      stop_rounds: { Args: { group_id: string }; Returns: undefined };
      track_rating_visible_to: {
        Args: { album_id: string; author_id: string; reader_id: string };
        Returns: boolean;
      };
      transfer_ownership: { Args: { group_id: string; new_owner_id: string }; Returns: undefined };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, 'public'>];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema['Tables'] & DefaultSchema['Views'])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema['Tables'] & DefaultSchema['Views'])
    ? (DefaultSchema['Tables'] & DefaultSchema['Views'])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema['Tables'] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema['Tables'] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema['Enums'] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums']
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums'][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema['Enums']
    ? DefaultSchema['Enums'][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    keyof DefaultSchema['CompositeTypes'] | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes']
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes'][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema['CompositeTypes']
    ? DefaultSchema['CompositeTypes'][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {},
  },
} as const;
