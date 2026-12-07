export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  public: {
    Tables: {
      business_source_identities: {
        Row: {
          business_id: string;
          created_at: string;
          external_id: string;
          first_run_id: string | null;
          id: string;
          source: string;
        };
        ComputedFields: never;
        Insert: {
          business_id: string;
          created_at?: string;
          external_id: string;
          first_run_id?: string | null;
          id?: string;
          source: string;
        };
        Update: {
          business_id?: string;
          created_at?: string;
          external_id?: string;
          first_run_id?: string | null;
          id?: string;
          source?: string;
        };
        Relationships: [
          {
            foreignKeyName: "business_source_identities_business_id_fkey";
            columns: ["business_id"];
            isOneToOne: false;
            referencedRelation: "businesses";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "business_source_identities_first_run_id_fkey";
            columns: ["first_run_id"];
            isOneToOne: false;
            referencedRelation: "discovery_runs";
            referencedColumns: ["id"];
          },
        ];
      };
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
          create_key: string | null;
          created_at: string;
          created_by: string | null;
          discovery_source: string;
          id: string;
          industry_key: string | null;
          maximum_leads: number;
          name: string;
          niche: string;
          status: Database["public"]["Enums"]["campaign_status"];
          target_locations: string[];
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          create_key?: string | null;
          created_at?: string;
          created_by?: string | null;
          discovery_source: string;
          id?: string;
          industry_key?: string | null;
          maximum_leads: number;
          name: string;
          niche: string;
          status?: Database["public"]["Enums"]["campaign_status"];
          target_locations: string[];
          updated_at?: string;
        };
        Update: {
          create_key?: string | null;
          created_at?: string;
          created_by?: string | null;
          discovery_source?: string;
          id?: string;
          industry_key?: string | null;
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
      discovery_candidates: {
        Row: {
          business_id: string | null;
          category: string | null;
          city: string | null;
          created_at: string;
          decision: string;
          external_id: string;
          id: string;
          lead_id: string | null;
          name: string;
          observed_at: string;
          occurrences: number;
          review_hints: string[];
          run_id: string;
          source: string;
        };
        ComputedFields: never;
        Insert: {
          business_id?: string | null;
          category?: string | null;
          city?: string | null;
          created_at?: string;
          decision: string;
          external_id: string;
          id?: string;
          lead_id?: string | null;
          name: string;
          observed_at: string;
          occurrences?: number;
          review_hints?: string[];
          run_id: string;
          source: string;
        };
        Update: {
          business_id?: string | null;
          category?: string | null;
          city?: string | null;
          created_at?: string;
          decision?: string;
          external_id?: string;
          id?: string;
          lead_id?: string | null;
          name?: string;
          observed_at?: string;
          occurrences?: number;
          review_hints?: string[];
          run_id?: string;
          source?: string;
        };
        Relationships: [
          {
            foreignKeyName: "discovery_candidates_business_id_fkey";
            columns: ["business_id"];
            isOneToOne: false;
            referencedRelation: "businesses";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "discovery_candidates_lead_id_fkey";
            columns: ["lead_id"];
            isOneToOne: false;
            referencedRelation: "leads";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "discovery_candidates_run_id_fkey";
            columns: ["run_id"];
            isOneToOne: false;
            referencedRelation: "discovery_runs";
            referencedColumns: ["id"];
          },
        ];
      };
      discovery_runs: {
        Row: {
          admitted: number;
          attempts: number;
          campaign_id: string;
          config: NonNullable<Json>;
          created_at: string;
          created_by: string | null;
          csv_payload_digest: string | null;
          discovered: number;
          duplicates: number;
          existing: number;
          finished_at: string | null;
          id: string;
          job_id: string | null;
          keywords: string[];
          pending_candidates: Json | null;
          request_id: string;
          safe_error: string | null;
          skipped: number;
          source: string;
          status: string;
          suppressed: number;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          admitted?: number;
          attempts?: number;
          campaign_id: string;
          config: NonNullable<Json>;
          created_at?: string;
          created_by?: string | null;
          csv_payload_digest?: string | null;
          discovered?: number;
          duplicates?: number;
          existing?: number;
          finished_at?: string | null;
          id?: string;
          job_id?: string | null;
          keywords?: string[];
          pending_candidates?: Json | null;
          request_id: string;
          safe_error?: string | null;
          skipped?: number;
          source: string;
          status?: string;
          suppressed?: number;
          updated_at?: string;
        };
        Update: {
          admitted?: number;
          attempts?: number;
          campaign_id?: string;
          config?: NonNullable<Json>;
          created_at?: string;
          created_by?: string | null;
          csv_payload_digest?: string | null;
          discovered?: number;
          duplicates?: number;
          existing?: number;
          finished_at?: string | null;
          id?: string;
          job_id?: string | null;
          keywords?: string[];
          pending_candidates?: Json | null;
          request_id?: string;
          safe_error?: string | null;
          skipped?: number;
          source?: string;
          status?: string;
          suppressed?: number;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "discovery_runs_campaign_id_fkey";
            columns: ["campaign_id"];
            isOneToOne: false;
            referencedRelation: "campaigns";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "discovery_runs_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "discovery_runs_job_id_fkey";
            columns: ["job_id"];
            isOneToOne: true;
            referencedRelation: "phase2_jobs";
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
      lead_score_versions: {
        Row: {
          analysis_id: string;
          factors: NonNullable<Json>;
          lead_id: string;
          score: number;
          scored_at: string;
          scorer_version: string;
        };
        ComputedFields: never;
        Insert: {
          analysis_id: string;
          factors: NonNullable<Json>;
          lead_id: string;
          score: number;
          scored_at: string;
          scorer_version: string;
        };
        Update: {
          analysis_id?: string;
          factors?: NonNullable<Json>;
          lead_id?: string;
          score?: number;
          scored_at?: string;
          scorer_version?: string;
        };
        Relationships: [
          {
            foreignKeyName: "lead_score_versions_analysis_id_lead_id_fkey";
            columns: ["analysis_id", "lead_id"];
            isOneToOne: false;
            referencedRelation: "website_analyses";
            referencedColumns: ["id", "lead_id"];
          },
        ];
      };
      lead_signals: {
        Row: {
          analysis_id: string | null;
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
          analysis_id?: string | null;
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
          analysis_id?: string | null;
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
            foreignKeyName: "lead_signals_analysis_lead_fkey";
            columns: ["analysis_id", "lead_id"];
            isOneToOne: false;
            referencedRelation: "website_analyses";
            referencedColumns: ["id", "lead_id"];
          },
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
      website_analyses: {
        Row: {
          actor_id: string | null;
          business_id: string;
          created_at: string;
          expected_updated_at: string;
          id: string;
          idempotency_key: string;
          job_id: string;
          lead_id: string;
          observation_reason: string | null;
          observation_status: string | null;
          observed_at: string | null;
          opportunity_summary: string | null;
          recommendations: NonNullable<Json>;
          website_url: string | null;
        };
        ComputedFields: never;
        Insert: {
          actor_id?: string | null;
          business_id: string;
          created_at?: string;
          expected_updated_at: string;
          id?: string;
          idempotency_key: string;
          job_id: string;
          lead_id: string;
          observation_reason?: string | null;
          observation_status?: string | null;
          observed_at?: string | null;
          opportunity_summary?: string | null;
          recommendations?: NonNullable<Json>;
          website_url?: string | null;
        };
        Update: {
          actor_id?: string | null;
          business_id?: string;
          created_at?: string;
          expected_updated_at?: string;
          id?: string;
          idempotency_key?: string;
          job_id?: string;
          lead_id?: string;
          observation_reason?: string | null;
          observation_status?: string | null;
          observed_at?: string | null;
          opportunity_summary?: string | null;
          recommendations?: NonNullable<Json>;
          website_url?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "website_analyses_actor_id_fkey";
            columns: ["actor_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "website_analyses_business_id_fkey";
            columns: ["business_id"];
            isOneToOne: false;
            referencedRelation: "businesses";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "website_analyses_job_id_fkey";
            columns: ["job_id"];
            isOneToOne: true;
            referencedRelation: "phase2_jobs";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "website_analyses_lead_id_fkey";
            columns: ["lead_id"];
            isOneToOne: false;
            referencedRelation: "leads";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      discovery_complete_run: {
        Args: { p_candidates: Json; p_run_id: string };
        Returns: undefined;
      };
      discovery_fail_run: {
        Args: { p_retryable: boolean; p_run_id: string; p_safe_error: string };
        Returns: undefined;
      };
      discovery_pending_candidates: { Args: { p_run_id: string }; Returns: Json };
      discovery_start_run: {
        Args: {
          p_campaign_id: string;
          p_candidates?: Json;
          p_expected_updated_at: string;
          p_idempotency_key: string;
          p_keywords: string[];
          p_request_id: string;
        };
        Returns: string;
      };
      intelligence_decide_evidence: {
        Args: { p_approve: boolean; p_id: string; p_note: string };
        Returns: string;
      };
      intelligence_evidence_inbox: {
        Args: { p_before?: string; p_lead_id: string };
        Returns: Json;
      };
      intelligence_history: {
        Args: { p_before?: string; p_before_id?: string; p_lead_id: string; p_limit: number };
        Returns: {
          created_at: string;
          evidence_ids: string[];
          factors: Json;
          id: string;
          observation_reason: string;
          observation_status: string;
          observed_at: string;
          opportunity_summary: string;
          recommendations: Json;
          score: number;
          scored_at: string;
          scorer_version: string;
          status: string;
        }[];
      };
      intelligence_submit: {
        Args: {
          p_expected_updated_at: string;
          p_idempotency_key: string;
          p_lead_id: string;
          p_request_id: string;
        };
        Returns: {
          id: string;
          kind: string;
          resource_id: string;
          status: string;
        }[];
      };
      intelligence_submit_evidence: {
        Args: {
          p_factor: string;
          p_lead_id: string;
          p_source_kind: string;
          p_source_reference: string;
          p_verification_note: string;
        };
        Returns: string;
      };
      outreach_action: {
        Args: {
          p_action: string;
          p_draft: string;
          p_due?: string;
          p_handoff?: string;
          p_note?: string;
          p_reported_at?: string;
          p_version: number;
        };
        Returns: Json;
      };
      outreach_save_draft: {
        Args: {
          p_address: string;
          p_body: string;
          p_channel: string;
          p_draft?: string;
          p_evidence?: string[];
          p_lead: string;
          p_subject: string;
          p_version?: number;
        };
        Returns: string;
      };
      outreach_workspace: { Args: { p_lead?: string }; Returns: Json };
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
        | "review_pain_point"
        | "website_reachable";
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
        "website_reachable",
      ],
      website_status: ["unknown", "missing", "working", "broken"],
    },
  },
} as const;
