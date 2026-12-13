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
          deezer_id: number;
          deezer_url: string | null;
          id: string;
          title: string;
          track_count: number;
          year: number | null;
        };
        ComputedFields: never;
        Insert: {
          artist: string;
          cover_url?: string | null;
          created_at?: string;
          deezer_id: number;
          deezer_url?: string | null;
          id?: string;
          title: string;
          track_count?: number;
          year?: number | null;
        };
        Update: {
          artist?: string;
          cover_url?: string | null;
          created_at?: string;
          deezer_id?: number;
          deezer_url?: string | null;
          id?: string;
          title?: string;
          track_count?: number;
          year?: number | null;
        };
        Relationships: [];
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
      profiles: {
        Row: {
          avatar_color: string;
          avatar_url: string | null;
          bio: string | null;
          created_at: string;
          display_name: string;
          id: string;
          updated_at: string;
          username: string | null;
        };
        ComputedFields: never;
        Insert: {
          avatar_color?: string;
          avatar_url?: string | null;
          bio?: string | null;
          created_at?: string;
          display_name?: string;
          id: string;
          updated_at?: string;
          username?: string | null;
        };
        Update: {
          avatar_color?: string;
          avatar_url?: string | null;
          bio?: string | null;
          created_at?: string;
          display_name?: string;
          id?: string;
          updated_at?: string;
          username?: string | null;
        };
        Relationships: [];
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
      tracks: {
        Row: {
          album_id: string;
          disc_number: number;
          duration_s: number | null;
          id: string;
          position: number;
          title: string;
        };
        ComputedFields: never;
        Insert: {
          album_id: string;
          disc_number?: number;
          duration_s?: number | null;
          id?: string;
          position: number;
          title: string;
        };
        Update: {
          album_id?: string;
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
      review_visible_to: {
        Args: { album_id: string; author_id: string; reader_id: string };
        Returns: boolean;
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
