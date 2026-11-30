export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  public: {
    Tables: {
      businesses: {
        Row: {
          address: string | null;
          category: string | null;
          city: string | null;
          country: string | null;
          created_at: string;
          email: string | null;
          id: string;
          latitude: number | null;
          longitude: number | null;
          name: string;
          phone: string | null;
          postal_code: string | null;
          rating: number | null;
          review_count: number | null;
          source: string;
          source_external_id: string | null;
          source_url: string | null;
          state: string | null;
          updated_at: string;
          website_status: Database["public"]["Enums"]["website_status"];
          website_url: string | null;
        };
        ComputedFields: never;
        Insert: {
          address?: string | null;
          category?: string | null;
          city?: string | null;
          country?: string | null;
          created_at?: string;
          email?: string | null;
          id?: string;
          latitude?: number | null;
          longitude?: number | null;
          name: string;
          phone?: string | null;
          postal_code?: string | null;
          rating?: number | null;
          review_count?: number | null;
          source: string;
          source_external_id?: string | null;
          source_url?: string | null;
          state?: string | null;
          updated_at?: string;
          website_status?: Database["public"]["Enums"]["website_status"];
          website_url?: string | null;
        };
        Update: {
          address?: string | null;
          category?: string | null;
          city?: string | null;
          country?: string | null;
          created_at?: string;
          email?: string | null;
          id?: string;
          latitude?: number | null;
          longitude?: number | null;
          name?: string;
          phone?: string | null;
          postal_code?: string | null;
          rating?: number | null;
          review_count?: number | null;
          source?: string;
          source_external_id?: string | null;
          source_url?: string | null;
          state?: string | null;
          updated_at?: string;
          website_status?: Database["public"]["Enums"]["website_status"];
          website_url?: string | null;
        };
        Relationships: [];
      };
      campaigns: {
        Row: {
          created_at: string;
          created_by: string | null;
          discovery_source: string;
          id: string;
          maximum_leads: number;
          name: string;
          niche: string;
          status: Database["public"]["Enums"]["campaign_status"];
          target_locations: string[];
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          created_by?: string | null;
          discovery_source: string;
          id?: string;
          maximum_leads: number;
          name: string;
          niche: string;
          status?: Database["public"]["Enums"]["campaign_status"];
          target_locations: string[];
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          discovery_source?: string;
          id?: string;
          maximum_leads?: number;
          name?: string;
          niche?: string;
          status?: Database["public"]["Enums"]["campaign_status"];
          target_locations?: string[];
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "campaigns_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      do_not_contact: {
        Row: {
          contact_identifier: string;
          contact_type: Database["public"]["Enums"]["contact_type"];
          created_at: string;
          created_by: string | null;
          id: string;
          reason: string;
        };
        ComputedFields: never;
        Insert: {
          contact_identifier: string;
          contact_type: Database["public"]["Enums"]["contact_type"];
          created_at?: string;
          created_by?: string | null;
          id?: string;
          reason: string;
        };
        Update: {
          contact_identifier?: string;
          contact_type?: Database["public"]["Enums"]["contact_type"];
          created_at?: string;
          created_by?: string | null;
          id?: string;
          reason?: string;
        };
        Relationships: [
          {
            foreignKeyName: "do_not_contact_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      events: {
        Row: {
          actor_id: string | null;
          created_at: string;
          event_type: string;
          id: string;
          lead_id: string | null;
          metadata: NonNullable<Json>;
          origin: string;
          request_id: string | null;
          resource_id: string | null;
          version: number;
        };
        ComputedFields: never;
        Insert: {
          actor_id?: string | null;
          created_at?: string;
          event_type: string;
          id?: string;
          lead_id?: string | null;
          metadata?: NonNullable<Json>;
          origin: string;
          request_id?: string | null;
          resource_id?: string | null;
          version?: number;
        };
        Update: {
          actor_id?: string | null;
          created_at?: string;
          event_type?: string;
          id?: string;
          lead_id?: string | null;
          metadata?: NonNullable<Json>;
          origin?: string;
          request_id?: string | null;
          resource_id?: string | null;
          version?: number;
        };
        Relationships: [
          {
            foreignKeyName: "events_actor_id_fkey";
            columns: ["actor_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "events_lead_id_fkey";
            columns: ["lead_id"];
            isOneToOne: false;
            referencedRelation: "leads";
            referencedColumns: ["id"];
          },
        ];
      };
      lead_signals: {
        Row: {
          created_at: string;
          description: string;
          detected_at: string;
          evidence: NonNullable<Json>;
          id: string;
          lead_id: string;
          signal_type: Database["public"]["Enums"]["signal_type"];
          source: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          description: string;
          detected_at: string;
          evidence: NonNullable<Json>;
          id?: string;
          lead_id: string;
          signal_type: Database["public"]["Enums"]["signal_type"];
          source: string;
        };
        Update: {
          created_at?: string;
          description?: string;
          detected_at?: string;
          evidence?: NonNullable<Json>;
          id?: string;
          lead_id?: string;
          signal_type?: Database["public"]["Enums"]["signal_type"];
          source?: string;
        };
        Relationships: [
          {
            foreignKeyName: "lead_signals_lead_id_fkey";
            columns: ["lead_id"];
            isOneToOne: false;
            referencedRelation: "leads";
            referencedColumns: ["id"];
          },
        ];
      };
      leads: {
        Row: {
          assigned_to: string | null;
          business_id: string;
          campaign_id: string | null;
          created_at: string;
          id: string;
          notes: string | null;
          score: number | null;
          stage: Database["public"]["Enums"]["lead_stage"];
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          assigned_to?: string | null;
          business_id: string;
          campaign_id?: string | null;
          created_at?: string;
          id?: string;
          notes?: string | null;
          score?: number | null;
          stage?: Database["public"]["Enums"]["lead_stage"];
          updated_at?: string;
        };
        Update: {
          assigned_to?: string | null;
          business_id?: string;
          campaign_id?: string | null;
          created_at?: string;
          id?: string;
          notes?: string | null;
          score?: number | null;
          stage?: Database["public"]["Enums"]["lead_stage"];
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "leads_assigned_to_fkey";
            columns: ["assigned_to"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "leads_business_id_fkey";
            columns: ["business_id"];
            isOneToOne: false;
            referencedRelation: "businesses";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "leads_campaign_id_fkey";
            columns: ["campaign_id"];
            isOneToOne: false;
            referencedRelation: "campaigns";
            referencedColumns: ["id"];
          },
        ];
      };
      phase2_jobs: {
        Row: {
          actor_id: string | null;
          attempt: number;
          available_at: string;
          created_at: string;
          finished_at: string | null;
          id: string;
          idempotency_key: string;
          kind: string;
          lease_expires_at: string | null;
          lease_id: string | null;
          request_id: string;
          requested_start: string | null;
          resource_id: string;
          safe_error: string | null;
          status: string;
        };
        ComputedFields: never;
        Insert: {
          actor_id?: string | null;
          attempt?: number;
          available_at?: string;
          created_at?: string;
          finished_at?: string | null;
          id?: string;
          idempotency_key: string;
          kind: string;
          lease_expires_at?: string | null;
          lease_id?: string | null;
          request_id: string;
          requested_start?: string | null;
          resource_id: string;
          safe_error?: string | null;
          status?: string;
        };
        Update: {
          actor_id?: string | null;
          attempt?: number;
          available_at?: string;
          created_at?: string;
          finished_at?: string | null;
          id?: string;
          idempotency_key?: string;
          kind?: string;
          lease_expires_at?: string | null;
          lease_id?: string | null;
          request_id?: string;
          requested_start?: string | null;
          resource_id?: string;
          safe_error?: string | null;
          status?: string;
        };
        Relationships: [
          {
            foreignKeyName: "phase2_jobs_actor_id_fkey";
            columns: ["actor_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      profiles: {
        Row: {
          created_at: string;
          display_name: string;
          id: string;
          is_active: boolean;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          display_name: string;
          id: string;
          is_active?: boolean;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          display_name?: string;
          id?: string;
          is_active?: boolean;
          updated_at?: string;
        };
        Relationships: [];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      phase2_admit_lead: {
        Args: { p_business_id: string; p_campaign_id?: string };
        Returns: {
          assigned_to: string | null;
          business_id: string;
          campaign_id: string | null;
          created_at: string;
          id: string;
          notes: string | null;
          score: number | null;
          stage: Database["public"]["Enums"]["lead_stage"];
          updated_at: string;
        };
        SetofOptions: {
          from: "*";
          to: "leads";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      phase2_enqueue_job: {
        Args: {
          p_idempotency_key: string;
          p_kind: string;
          p_not_before?: string;
          p_request_id: string;
          p_resource_id: string;
        };
        Returns: {
          id: string;
          kind: string;
          resource_id: string;
          status: string;
        }[];
      };
      phase2_get_job: {
        Args: { p_job_id: string };
        Returns: {
          id: string;
          kind: string;
          resource_id: string;
          status: string;
        }[];
      };
      phase2_transition_lead: {
        Args: {
          p_expected_updated_at: string;
          p_lead_id: string;
          p_manual_contact?: boolean;
          p_request_id: string;
          p_stage: Database["public"]["Enums"]["lead_stage"];
        };
        Returns: {
          assigned_to: string | null;
          business_id: string;
          campaign_id: string | null;
          created_at: string;
          id: string;
          notes: string | null;
          score: number | null;
          stage: Database["public"]["Enums"]["lead_stage"];
          updated_at: string;
        };
        SetofOptions: {
          from: "*";
          to: "leads";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
    };
    Enums: {
      campaign_status: "draft" | "active" | "paused" | "completed" | "archived";
      contact_type: "email" | "phone";
      lead_stage:
        | "new"
        | "qualified"
        | "contacted"
        | "replied"
        | "interested"
        | "proposal_sent"
        | "won"
        | "lost"
        | "archived";
      signal_type:
        | "no_website"
        | "broken_website"
        | "poor_mobile_experience"
        | "slow_website"
        | "recent_reviews"
        | "newly_registered_business"
        | "review_pain_point";
      website_status: "unknown" | "missing" | "working" | "broken";
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema["Enums"] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    keyof DefaultSchema["CompositeTypes"] | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {
      campaign_status: ["draft", "active", "paused", "completed", "archived"],
      contact_type: ["email", "phone"],
      lead_stage: [
        "new",
        "qualified",
        "contacted",
        "replied",
        "interested",
        "proposal_sent",
        "won",
        "lost",
        "archived",
      ],
      signal_type: [
        "no_website",
        "broken_website",
        "poor_mobile_experience",
        "slow_website",
        "recent_reviews",
        "newly_registered_business",
        "review_pain_point",
      ],
      website_status: ["unknown", "missing", "working", "broken"],
    },
  },
} as const;
