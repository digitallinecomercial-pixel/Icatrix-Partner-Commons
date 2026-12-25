export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.2"
  }
  public: {
    Tables: {
      activities: {
        Row: {
          completed_at: string | null
          content: string
          created_at: string
          due_at: string | null
          id: string
          opportunity_id: string
          partner_id: string
          type: string
        }
        ComputedFields: never
        Insert: {
          completed_at?: string | null
          content: string
          created_at?: string
          due_at?: string | null
          id?: string
          opportunity_id: string
          partner_id: string
          type: string
        }
        Update: {
          completed_at?: string | null
          content?: string
          created_at?: string
          due_at?: string | null
          id?: string
          opportunity_id?: string
          partner_id?: string
          type?: string
        }
        Relationships: [
          {
            foreignKeyName: "activities_opportunity_id_fkey"
            columns: ["opportunity_id"]
            isOneToOne: false
            referencedRelation: "opportunities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "activities_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      audit_logs: {
        Row: {
          action: string
          actor_id: string | null
          created_at: string
          details: NonNullable<Json>
          entity_id: string | null
          entity_type: string
          id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id?: string | null
          created_at?: string
          details?: NonNullable<Json>
          entity_id?: string | null
          entity_type: string
          id?: string
        }
        Update: {
          action?: string
          actor_id?: string | null
          created_at?: string
          details?: NonNullable<Json>
          entity_id?: string | null
          entity_type?: string
          id?: string
        }
        Relationships: []
      }
      campaigns: {
        Row: {
          audience: string | null
          code: string
          created_at: string
          created_by: string | null
          description: string | null
          ends_at: string | null
          id: string
          name: string
          promo_code: string | null
          starts_at: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          audience?: string | null
          code: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          ends_at?: string | null
          id?: string
          name: string
          promo_code?: string | null
          starts_at: string
          status?: string
          updated_at?: string
        }
        Update: {
          audience?: string | null
          code?: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          ends_at?: string | null
          id?: string
          name?: string
          promo_code?: string | null
          starts_at?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "campaigns_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      commission_rules: {
        Row: {
          active: boolean
          campaign_code: string | null
          category: string
          created_at: string
          created_by: string | null
          ends_at: string | null
          id: string
          min_active_sellers: number | null
          name: string
          percentage: number
          priority: number
          region: string
          starts_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          campaign_code?: string | null
          category?: string
          created_at?: string
          created_by?: string | null
          ends_at?: string | null
          id?: string
          min_active_sellers?: number | null
          name: string
          percentage: number
          priority?: number
          region?: string
          starts_at?: string
        }
        Update: {
          active?: boolean
          campaign_code?: string | null
          category?: string
          created_at?: string
          created_by?: string | null
          ends_at?: string | null
          id?: string
          min_active_sellers?: number | null
          name?: string
          percentage?: number
          priority?: number
          region?: string
          starts_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "commission_rules_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      commission_status_history: {
        Row: {
          actor_id: string | null
          commission_id: string
          created_at: string
          id: string
          new_status: Database["public"]["Enums"]["commission_status"]
          previous_status:
            | Database["public"]["Enums"]["commission_status"]
            | null
          reason: string
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          commission_id: string
          created_at?: string
          id?: string
          new_status: Database["public"]["Enums"]["commission_status"]
          previous_status?:
            | Database["public"]["Enums"]["commission_status"]
            | null
          reason: string
        }
        Update: {
          actor_id?: string | null
          commission_id?: string
          created_at?: string
          id?: string
          new_status?: Database["public"]["Enums"]["commission_status"]
          previous_status?:
            | Database["public"]["Enums"]["commission_status"]
            | null
          reason?: string
        }
        Relationships: [
          {
            foreignKeyName: "commission_status_history_commission_id_fkey"
            columns: ["commission_id"]
            isOneToOne: false
            referencedRelation: "commissions"
            referencedColumns: ["id"]
          },
        ]
      }
      commissions: {
        Row: {
          amount_cents: number
          approved_at: string | null
          created_at: string
          eligible_amount_cents: number
          external_event_id: string
          id: string
          kind: string
          occurred_at: string
          original_commission_id: string | null
          paid_at: string | null
          partner_id: string
          percentage: number
          reason: string
          referred_client_id: string | null
          rule_id: string | null
          source_commission_id: string | null
          status: Database["public"]["Enums"]["commission_status"]
          subscription_id: string | null
          team_id: string | null
        }
        ComputedFields: never
        Insert: {
          amount_cents: number
          approved_at?: string | null
          created_at?: string
          eligible_amount_cents: number
          external_event_id: string
          id?: string
          kind?: string
          occurred_at?: string
          original_commission_id?: string | null
          paid_at?: string | null
          partner_id: string
          percentage: number
          reason: string
          referred_client_id?: string | null
          rule_id?: string | null
          source_commission_id?: string | null
          status?: Database["public"]["Enums"]["commission_status"]
          subscription_id?: string | null
          team_id?: string | null
        }
        Update: {
          amount_cents?: number
          approved_at?: string | null
          created_at?: string
          eligible_amount_cents?: number
          external_event_id?: string
          id?: string
          kind?: string
          occurred_at?: string
          original_commission_id?: string | null
          paid_at?: string | null
          partner_id?: string
          percentage?: number
          reason?: string
          referred_client_id?: string | null
          rule_id?: string | null
          source_commission_id?: string | null
          status?: Database["public"]["Enums"]["commission_status"]
          subscription_id?: string | null
          team_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "commissions_original_commission_id_fkey"
            columns: ["original_commission_id"]
            isOneToOne: false
            referencedRelation: "commissions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "commissions_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "commissions_referred_client_id_fkey"
            columns: ["referred_client_id"]
            isOneToOne: false
            referencedRelation: "referred_clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "commissions_rule_id_fkey"
            columns: ["rule_id"]
            isOneToOne: false
            referencedRelation: "commission_rules"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "commissions_source_commission_id_fkey"
            columns: ["source_commission_id"]
            isOneToOne: false
            referencedRelation: "commissions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "commissions_subscription_id_fkey"
            columns: ["subscription_id"]
            isOneToOne: false
            referencedRelation: "subscriptions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "commissions_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      consents: {
        Row: {
          accepted_at: string
          id: string
          marketing: boolean
          privacy_version: string
          terms_version: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string
          id?: string
          marketing?: boolean
          privacy_version: string
          terms_version: string
          user_id: string
        }
        Update: {
          accepted_at?: string
          id?: string
          marketing?: boolean
          privacy_version?: string
          terms_version?: string
          user_id?: string
        }
        Relationships: []
      }
      financial_ledger: {
        Row: {
          amount_cents: number
          commission_id: string | null
          created_at: string
          created_by: string | null
          entry_type: string
          external_event_id: string | null
          id: string
          partner_id: string
          reason: string
          withdrawal_id: string | null
        }
        ComputedFields: never
        Insert: {
          amount_cents: number
          commission_id?: string | null
          created_at?: string
          created_by?: string | null
          entry_type: string
          external_event_id?: string | null
          id?: string
          partner_id: string
          reason: string
          withdrawal_id?: string | null
        }
        Update: {
          amount_cents?: number
          commission_id?: string | null
          created_at?: string
          created_by?: string | null
          entry_type?: string
          external_event_id?: string | null
          id?: string
          partner_id?: string
          reason?: string
          withdrawal_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "financial_ledger_commission_id_fkey"
            columns: ["commission_id"]
            isOneToOne: false
            referencedRelation: "commissions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "financial_ledger_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "financial_ledger_withdrawal_id_fkey"
            columns: ["withdrawal_id"]
            isOneToOne: false
            referencedRelation: "withdrawals"
            referencedColumns: ["id"]
          },
        ]
      }
      icatrix_billing_inbox: {
        Row: {
          error: string | null
          event_type: string
          id: string
          payload: NonNullable<Json>
          processed_at: string | null
          received_at: string
          source_event_id: string
          status: string
        }
        ComputedFields: never
        Insert: {
          error?: string | null
          event_type: string
          id?: string
          payload: NonNullable<Json>
          processed_at?: string | null
          received_at?: string
          source_event_id: string
          status?: string
        }
        Update: {
          error?: string | null
          event_type?: string
          id?: string
          payload?: NonNullable<Json>
          processed_at?: string | null
          received_at?: string
          source_event_id?: string
          status?: string
        }
        Relationships: []
      }
      icatrix_billing_payments: {
        Row: {
          balance_transaction_ids: NonNullable<Json>
          charge_ids: NonNullable<Json>
          commission_id: string
          created_at: string
          currency: string
          eligible_amount_cents: number
          gross_amount_cents: number
          invoice_id: string
          net_received_cents: number
          original_commission_amount_cents: number | null
          original_eligible_amount_cents: number | null
          stripe_fees_cents: number
          tax_cents: number
        }
        ComputedFields: never
        Insert: {
          balance_transaction_ids: NonNullable<Json>
          charge_ids: NonNullable<Json>
          commission_id: string
          created_at?: string
          currency: string
          eligible_amount_cents: number
          gross_amount_cents: number
          invoice_id: string
          net_received_cents: number
          original_commission_amount_cents?: number | null
          original_eligible_amount_cents?: number | null
          stripe_fees_cents: number
          tax_cents: number
        }
        Update: {
          balance_transaction_ids?: NonNullable<Json>
          charge_ids?: NonNullable<Json>
          commission_id?: string
          created_at?: string
          currency?: string
          eligible_amount_cents?: number
          gross_amount_cents?: number
          invoice_id?: string
          net_received_cents?: number
          original_commission_amount_cents?: number | null
          original_eligible_amount_cents?: number | null
          stripe_fees_cents?: number
          tax_cents?: number
        }
        Relationships: [
          {
            foreignKeyName: "icatrix_billing_payments_commission_id_fkey"
            columns: ["commission_id"]
            isOneToOne: false
            referencedRelation: "commissions"
            referencedColumns: ["id"]
          },
        ]
      }
      icatrix_billing_refunds: {
        Row: {
          balance_transaction_id: string
          charge_id: string
          created_at: string
          currency: string
          event_id: string
          gross_amount_cents: number
          invoice_id: string
          net_amount_cents: number
          refund_id: string
          reversed_amount_cents: number
          reversed_eligible_amount_cents: number
        }
        ComputedFields: never
        Insert: {
          balance_transaction_id: string
          charge_id: string
          created_at?: string
          currency: string
          event_id: string
          gross_amount_cents: number
          invoice_id: string
          net_amount_cents: number
          refund_id: string
          reversed_amount_cents?: number
          reversed_eligible_amount_cents?: number
        }
        Update: {
          balance_transaction_id?: string
          charge_id?: string
          created_at?: string
          currency?: string
          event_id?: string
          gross_amount_cents?: number
          invoice_id?: string
          net_amount_cents?: number
          refund_id?: string
          reversed_amount_cents?: number
          reversed_eligible_amount_cents?: number
        }
        Relationships: [
          {
            foreignKeyName: "icatrix_billing_refunds_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "icatrix_billing_payments"
            referencedColumns: ["invoice_id"]
          },
        ]
      }
      icatrix_signup_inbox: {
        Row: {
          error: string | null
          id: string
          payload: NonNullable<Json>
          processed_at: string | null
          received_at: string
          source_event_id: string
          status: string
        }
        ComputedFields: never
        Insert: {
          error?: string | null
          id?: string
          payload: NonNullable<Json>
          processed_at?: string | null
          received_at?: string
          source_event_id: string
          status?: string
        }
        Update: {
          error?: string | null
          id?: string
          payload?: NonNullable<Json>
          processed_at?: string | null
          received_at?: string
          source_event_id?: string
          status?: string
        }
        Relationships: []
      }
      material_downloads: {
        Row: {
          downloaded_at: string
          id: string
          material_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          downloaded_at?: string
          id?: string
          material_id: string
          user_id: string
        }
        Update: {
          downloaded_at?: string
          id?: string
          material_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "material_downloads_material_id_fkey"
            columns: ["material_id"]
            isOneToOne: false
            referencedRelation: "materials"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "material_downloads_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      materials: {
        Row: {
          content: string | null
          created_at: string
          description: string
          file_url: string | null
          id: string
          published: boolean
          tag: string | null
          title: string
          type: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          content?: string | null
          created_at?: string
          description: string
          file_url?: string | null
          id?: string
          published?: boolean
          tag?: string | null
          title: string
          type: string
          updated_at?: string
        }
        Update: {
          content?: string | null
          created_at?: string
          description?: string
          file_url?: string | null
          id?: string
          published?: boolean
          tag?: string | null
          title?: string
          type?: string
          updated_at?: string
        }
        Relationships: []
      }
      opportunities: {
        Row: {
          city: string | null
          converted_at: string | null
          country: string
          created_at: string
          do_not_contact: boolean
          email: string | null
          establishment: string
          id: string
          next_contact_at: string | null
          notes: string | null
          partner_id: string
          phone: string | null
          prospected_at: string
          responsible_name: string | null
          segment: string | null
          source: string | null
          state: string | null
          status: Database["public"]["Enums"]["opportunity_status"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          city?: string | null
          converted_at?: string | null
          country?: string
          created_at?: string
          do_not_contact?: boolean
          email?: string | null
          establishment: string
          id?: string
          next_contact_at?: string | null
          notes?: string | null
          partner_id: string
          phone?: string | null
          prospected_at?: string
          responsible_name?: string | null
          segment?: string | null
          source?: string | null
          state?: string | null
          status?: Database["public"]["Enums"]["opportunity_status"]
          updated_at?: string
        }
        Update: {
          city?: string | null
          converted_at?: string | null
          country?: string
          created_at?: string
          do_not_contact?: boolean
          email?: string | null
          establishment?: string
          id?: string
          next_contact_at?: string | null
          notes?: string | null
          partner_id?: string
          phone?: string | null
          prospected_at?: string
          responsible_name?: string | null
          segment?: string | null
          source?: string | null
          state?: string | null
          status?: Database["public"]["Enums"]["opportunity_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "opportunities_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      partner_financial_debts: {
        Row: {
          amount_cents: number
          created_at: string
          id: string
          partner_id: string
          refund_id: string
          resolved_at: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          amount_cents: number
          created_at?: string
          id?: string
          partner_id: string
          refund_id: string
          resolved_at?: string | null
          status?: string
        }
        Update: {
          amount_cents?: number
          created_at?: string
          id?: string
          partner_id?: string
          refund_id?: string
          resolved_at?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "partner_financial_debts_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "partner_financial_debts_refund_id_fkey"
            columns: ["refund_id"]
            isOneToOne: true
            referencedRelation: "icatrix_billing_refunds"
            referencedColumns: ["refund_id"]
          },
        ]
      }
      partner_financial_holds: {
        Row: {
          created_at: string
          event_id: string
          invoice_id: string | null
          partner_id: string
          reason: string
          resolved_at: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          event_id: string
          invoice_id?: string | null
          partner_id: string
          reason: string
          resolved_at?: string | null
          status?: string
        }
        Update: {
          created_at?: string
          event_id?: string
          invoice_id?: string | null
          partner_id?: string
          reason?: string
          resolved_at?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "partner_financial_holds_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      plans: {
        Row: {
          active: boolean
          code: string
          currency: string
          name: string
          price_cents: number
          region: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          code: string
          currency?: string
          name: string
          price_cents: number
          region?: string
        }
        Update: {
          active?: boolean
          code?: string
          currency?: string
          name?: string
          price_cents?: number
          region?: string
        }
        Relationships: []
      }
      privacy_requests: {
        Row: {
          created_at: string
          details: string | null
          id: string
          resolved_at: string | null
          status: string
          type: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          details?: string | null
          id?: string
          resolved_at?: string | null
          status?: string
          type: string
          user_id: string
        }
        Update: {
          created_at?: string
          details?: string | null
          id?: string
          resolved_at?: string | null
          status?: string
          type?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "privacy_requests_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          approved_at: string | null
          city: string | null
          country: string
          created_at: string
          currency: string
          email: string
          experience: string | null
          full_name: string
          id: string
          language: string
          phone: string | null
          referral_code: string
          rejection_reason: string | null
          segments: string[]
          state: string | null
          status: Database["public"]["Enums"]["partner_status"]
          timezone: string
          updated_at: string
          whatsapp: string | null
          work_mode: string | null
        }
        ComputedFields: never
        Insert: {
          approved_at?: string | null
          city?: string | null
          country?: string
          created_at?: string
          currency?: string
          email: string
          experience?: string | null
          full_name?: string
          id: string
          language?: string
          phone?: string | null
          referral_code?: string
          rejection_reason?: string | null
          segments?: string[]
          state?: string | null
          status?: Database["public"]["Enums"]["partner_status"]
          timezone?: string
          updated_at?: string
          whatsapp?: string | null
          work_mode?: string | null
        }
        Update: {
          approved_at?: string | null
          city?: string | null
          country?: string
          created_at?: string
          currency?: string
          email?: string
          experience?: string | null
          full_name?: string
          id?: string
          language?: string
          phone?: string | null
          referral_code?: string
          rejection_reason?: string | null
          segments?: string[]
          state?: string | null
          status?: Database["public"]["Enums"]["partner_status"]
          timezone?: string
          updated_at?: string
          whatsapp?: string | null
          work_mode?: string | null
        }
        Relationships: []
      }
      program_settings: {
        Row: {
          description: string | null
          key: string
          updated_at: string
          updated_by: string | null
          value: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          description?: string | null
          key: string
          updated_at?: string
          updated_by?: string | null
          value: NonNullable<Json>
        }
        Update: {
          description?: string | null
          key?: string
          updated_at?: string
          updated_by?: string | null
          value?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "program_settings_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      referrals: {
        Row: {
          campaign_code: string | null
          clicked_at: string
          converted_at: string | null
          id: string
          partner_id: string
          visitor_token: string
        }
        ComputedFields: never
        Insert: {
          campaign_code?: string | null
          clicked_at?: string
          converted_at?: string | null
          id?: string
          partner_id: string
          visitor_token: string
        }
        Update: {
          campaign_code?: string | null
          clicked_at?: string
          converted_at?: string | null
          id?: string
          partner_id?: string
          visitor_token?: string
        }
        Relationships: [
          {
            foreignKeyName: "referrals_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      referred_clients: {
        Row: {
          attribution_source: string
          attribution_status: string
          business_name: string
          contact_name: string | null
          created_at: string
          email: string | null
          external_customer_id: string | null
          first_referred_at: string
          id: string
          metadata: NonNullable<Json>
          opportunity_id: string | null
          partner_id: string
          phone: string | null
          referral_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          attribution_source?: string
          attribution_status?: string
          business_name: string
          contact_name?: string | null
          created_at?: string
          email?: string | null
          external_customer_id?: string | null
          first_referred_at?: string
          id?: string
          metadata?: NonNullable<Json>
          opportunity_id?: string | null
          partner_id: string
          phone?: string | null
          referral_id?: string | null
          updated_at?: string
        }
        Update: {
          attribution_source?: string
          attribution_status?: string
          business_name?: string
          contact_name?: string | null
          created_at?: string
          email?: string | null
          external_customer_id?: string | null
          first_referred_at?: string
          id?: string
          metadata?: NonNullable<Json>
          opportunity_id?: string | null
          partner_id?: string
          phone?: string | null
          referral_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "referred_clients_opportunity_id_fkey"
            columns: ["opportunity_id"]
            isOneToOne: false
            referencedRelation: "opportunities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "referred_clients_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "referred_clients_referral_id_fkey"
            columns: ["referral_id"]
            isOneToOne: false
            referencedRelation: "referrals"
            referencedColumns: ["id"]
          },
        ]
      }
      subscriptions: {
        Row: {
          attribution_source: string
          cancelled_at: string | null
          created_at: string
          current_period_end: string | null
          external_customer_id: string
          external_subscription_id: string
          id: string
          metadata: NonNullable<Json>
          plan_code: string | null
          referred_client_id: string
          started_at: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          attribution_source?: string
          cancelled_at?: string | null
          created_at?: string
          current_period_end?: string | null
          external_customer_id: string
          external_subscription_id: string
          id?: string
          metadata?: NonNullable<Json>
          plan_code?: string | null
          referred_client_id: string
          started_at?: string | null
          status: string
          updated_at?: string
        }
        Update: {
          attribution_source?: string
          cancelled_at?: string | null
          created_at?: string
          current_period_end?: string | null
          external_customer_id?: string
          external_subscription_id?: string
          id?: string
          metadata?: NonNullable<Json>
          plan_code?: string | null
          referred_client_id?: string
          started_at?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "subscriptions_plan_code_fkey"
            columns: ["plan_code"]
            isOneToOne: false
            referencedRelation: "plans"
            referencedColumns: ["code"]
          },
          {
            foreignKeyName: "subscriptions_referred_client_id_fkey"
            columns: ["referred_client_id"]
            isOneToOne: false
            referencedRelation: "referred_clients"
            referencedColumns: ["id"]
          },
        ]
      }
      team_managers: {
        Row: {
          created_at: string
          team_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          team_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          team_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "team_managers_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_managers_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      team_members: {
        Row: {
          active: boolean
          joined_at: string
          team_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          joined_at?: string
          team_id: string
          user_id: string
        }
        Update: {
          active?: boolean
          joined_at?: string
          team_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "team_members_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_members_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      teams: {
        Row: {
          active: boolean
          country: string
          created_at: string
          id: string
          invite_code: string
          leader_id: string | null
          name: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          country?: string
          created_at?: string
          id?: string
          invite_code?: string
          leader_id?: string | null
          name: string
          updated_at?: string
        }
        Update: {
          active?: boolean
          country?: string
          created_at?: string
          id?: string
          invite_code?: string
          leader_id?: string | null
          name?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "teams_leader_id_fkey"
            columns: ["leader_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      training_progress: {
        Row: {
          certificate_code: string | null
          completed_at: string | null
          id: string
          progress_percent: number
          quiz_score: number | null
          training_id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          certificate_code?: string | null
          completed_at?: string | null
          id?: string
          progress_percent?: number
          quiz_score?: number | null
          training_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          certificate_code?: string | null
          completed_at?: string | null
          id?: string
          progress_percent?: number
          quiz_score?: number | null
          training_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "training_progress_training_id_fkey"
            columns: ["training_id"]
            isOneToOne: false
            referencedRelation: "trainings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "training_progress_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      trainings: {
        Row: {
          category: string
          content: string
          created_at: string
          description: string
          duration_minutes: number
          id: string
          material_url: string | null
          passing_score: number
          published: boolean
          quiz_questions: NonNullable<Json>
          slug: string
          sort_order: number
          title: string
          updated_at: string
          video_url: string | null
        }
        ComputedFields: never
        Insert: {
          category: string
          content: string
          created_at?: string
          description: string
          duration_minutes?: number
          id?: string
          material_url?: string | null
          passing_score?: number
          published?: boolean
          quiz_questions?: NonNullable<Json>
          slug: string
          sort_order?: number
          title: string
          updated_at?: string
          video_url?: string | null
        }
        Update: {
          category?: string
          content?: string
          created_at?: string
          description?: string
          duration_minutes?: number
          id?: string
          material_url?: string | null
          passing_score?: number
          published?: boolean
          quiz_questions?: NonNullable<Json>
          slug?: string
          sort_order?: number
          title?: string
          updated_at?: string
          video_url?: string | null
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      webhook_events: {
        Row: {
          error: string | null
          event_id: string
          event_type: string
          id: string
          payload: NonNullable<Json>
          processed_at: string | null
          received_at: string
          status: string
        }
        ComputedFields: never
        Insert: {
          error?: string | null
          event_id: string
          event_type: string
          id?: string
          payload: NonNullable<Json>
          processed_at?: string | null
          received_at?: string
          status?: string
        }
        Update: {
          error?: string | null
          event_id?: string
          event_type?: string
          id?: string
          payload?: NonNullable<Json>
          processed_at?: string | null
          received_at?: string
          status?: string
        }
        Relationships: []
      }
      withdrawal_items: {
        Row: {
          commission_id: string
          withdrawal_id: string
        }
        ComputedFields: never
        Insert: {
          commission_id: string
          withdrawal_id: string
        }
        Update: {
          commission_id?: string
          withdrawal_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "withdrawal_items_commission_id_fkey"
            columns: ["commission_id"]
            isOneToOne: true
            referencedRelation: "commissions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "withdrawal_items_withdrawal_id_fkey"
            columns: ["withdrawal_id"]
            isOneToOne: false
            referencedRelation: "withdrawals"
            referencedColumns: ["id"]
          },
        ]
      }
      withdrawals: {
        Row: {
          amount_cents: number
          id: string
          paid_at: string | null
          partner_id: string
          receipt_url: string | null
          receiving_key: string | null
          receiving_key_type: string | null
          rejection_reason: string | null
          requested_at: string
          reviewed_at: string | null
          reviewed_by: string | null
          status: Database["public"]["Enums"]["withdrawal_status"]
        }
        ComputedFields: never
        Insert: {
          amount_cents: number
          id?: string
          paid_at?: string | null
          partner_id: string
          receipt_url?: string | null
          receiving_key?: string | null
          receiving_key_type?: string | null
          rejection_reason?: string | null
          requested_at?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: Database["public"]["Enums"]["withdrawal_status"]
        }
        Update: {
          amount_cents?: number
          id?: string
          paid_at?: string | null
          partner_id?: string
          receipt_url?: string | null
          receiving_key?: string | null
          receiving_key_type?: string | null
          rejection_reason?: string | null
          requested_at?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: Database["public"]["Enums"]["withdrawal_status"]
        }
        Relationships: [
          {
            foreignKeyName: "withdrawals_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "withdrawals_reviewed_by_fkey"
            columns: ["reviewed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      accept_icatrix_billing_event: {
        Args: { p_event_id: string; p_event_type: string; p_payload: Json }
        Returns: Json
      }
      can_access_partner: { Args: { target_user_id: string }; Returns: boolean }
      cancel_partner_pending_withdrawals: {
        Args: { p_partner_id: string; p_reason: string }
        Returns: undefined
      }
      create_my_team: { Args: { p_name: string }; Returns: string }
      get_admin_dashboard: { Args: Record<PropertyKey, never>; Returns: Json }
      get_admin_teams_overview: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      get_financial_summary: { Args: Record<PropertyKey, never>; Returns: Json }
      get_leadership_status: { Args: Record<PropertyKey, never>; Returns: Json }
      get_partner_dashboard: { Args: Record<PropertyKey, never>; Returns: Json }
      get_referral_partner: {
        Args: { p_code: string }
        Returns: {
          city: string
          full_name: string
          referral_code: string
          state: string
        }[]
      }
      get_team_dashboard: { Args: Record<PropertyKey, never>; Returns: Json }
      get_team_invite: {
        Args: { p_code: string }
        Returns: {
          leader_name: string
          team_name: string
        }[]
      }
      get_training_quiz: { Args: { p_training_id: string }; Returns: Json }
      get_training_quiz_admin: {
        Args: { p_training_id: string }
        Returns: Json
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      is_active_partner: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_admin: { Args: Record<PropertyKey, never>; Returns: boolean }
      leadership_active_clients: {
        Args: { p_partner: string }
        Returns: number
      }
      leadership_new_sales: {
        Args: { p_days: number; p_seller: string }
        Returns: number
      }
      leadership_rate: {
        Args: { p_active_sellers: number }
        Returns: {
          percentage: number
          rule_id: string
        }[]
      }
      leadership_setting: {
        Args: { p_default: number; p_key: string }
        Returns: number
      }
      leadership_team_active_sellers: {
        Args: { p_team: string }
        Returns: number
      }
      manage_user_role: {
        Args: {
          p_operation: string
          p_role: Database["public"]["Enums"]["app_role"]
          p_user_id: string
        }
        Returns: undefined
      }
      process_billing_event: {
        Args: { p_event_id: string; p_event_type: string; p_payload: Json }
        Returns: Json
      }
      process_icatrix_billing_event: {
        Args: { p_event_id: string; p_event_type: string; p_payload: Json }
        Returns: Json
      }
      process_icatrix_billing_refund: {
        Args: { p_event_id: string; p_inbox_id: string; p_payload: Json }
        Returns: Json
      }
      process_icatrix_signup_event: {
        Args: { p_event_id: string; p_payload: Json }
        Returns: Json
      }
      record_partner_stripe_event: {
        Args: { p_event_id: string; p_event_type: string; p_payload: Json }
        Returns: Json
      }
      register_referral_click: {
        Args: { p_campaign: string; p_code: string; p_visitor_token: string }
        Returns: string
      }
      register_referred_lead: {
        Args: {
          p_business: string
          p_code: string
          p_contact: string
          p_email: string
          p_phone: string
          p_referral_id: string
        }
        Returns: string
      }
      remove_my_team_member: { Args: { p_user_id: string }; Returns: undefined }
      request_withdrawal: {
        Args: { p_amount_cents: number; p_key: string; p_key_type: string }
        Returns: string
      }
      resolve_partner_financial_debt: {
        Args: { p_reason: string; p_refund_id: string }
        Returns: undefined
      }
      resolve_partner_financial_hold: {
        Args: { p_event_id: string; p_reason: string }
        Returns: undefined
      }
      review_withdrawal: {
        Args: {
          p_id: string
          p_reason: string
          p_receipt_url: string
          p_status: Database["public"]["Enums"]["withdrawal_status"]
        }
        Returns: undefined
      }
      set_commission_status: {
        Args: {
          p_id: string
          p_reason: string
          p_status: Database["public"]["Enums"]["commission_status"]
        }
        Returns: undefined
      }
      submit_training: {
        Args: { p_answers: Json; p_training_id: string }
        Returns: Json
      }
      user_team_ids: { Args: Record<PropertyKey, never>; Returns: string[] }
    }
    Enums: {
      app_role:
        | "superadmin"
        | "administrador"
        | "gerente_comercial"
        | "lider_comercial"
        | "parceiro_comercial"
        | "cliente_indicado"
      commission_status:
        | "pending"
        | "eligible"
        | "approved"
        | "blocked"
        | "paid"
        | "reversed"
      opportunity_status:
        | "novo_prospect"
        | "primeiro_contato"
        | "aguardando_resposta"
        | "interessado"
        | "demonstracao_agendada"
        | "teste_iniciado"
        | "conversao"
        | "nao_convertido"
        | "perdido"
      partner_status: "pending" | "approved" | "rejected" | "suspended"
      withdrawal_status:
        | "pending"
        | "approved"
        | "rejected"
        | "paid"
        | "cancelled"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: [
        "superadmin",
        "administrador",
        "gerente_comercial",
        "lider_comercial",
        "parceiro_comercial",
        "cliente_indicado",
      ],
      commission_status: [
        "pending",
        "eligible",
        "approved",
        "blocked",
        "paid",
        "reversed",
      ],
      opportunity_status: [
        "novo_prospect",
        "primeiro_contato",
        "aguardando_resposta",
        "interessado",
        "demonstracao_agendada",
        "teste_iniciado",
        "conversao",
        "nao_convertido",
        "perdido",
      ],
      partner_status: ["pending", "approved", "rejected", "suspended"],
      withdrawal_status: [
        "pending",
        "approved",
        "rejected",
        "paid",
        "cancelled",
      ],
    },
  },
} as const
