/**
 * Hand-maintained subset of generated Supabase types.
 * Regenerate with: `supabase gen types typescript --local > src/database.types.ts`
 * after migrations stabilize.
 *
 * Shape matches `@supabase/supabase-js` GenericSchema (Tables/Views/Functions/Enums/CompositeTypes).
 */
export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

type EmptyRelationships = [];

export interface Database {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string;
          role:
            | 'rider'
            | 'driver'
            | 'partner'
            | 'admin'
            | 'superadmin'
            | 'support_agent';
          email: string | null;
          phone: string | null;
          phone_verified: boolean;
          first_name: string;
          last_name: string;
          market_id: string | null;
          wallet_balance_minor: number;
          locale: string;
          is_active: boolean;
          staff_role_key: string | null;
          staff_permission_ids: string[] | null;
          created_at: string;
          updated_at: string;
        };
        Insert: Partial<Database['public']['Tables']['profiles']['Row']> & { id: string };
        Update: Partial<Database['public']['Tables']['profiles']['Row']>;
        Relationships: EmptyRelationships;
      };
      markets: {
        Row: {
          id: string;
          name: string;
          slug: string;
          currency_code: string;
          pricing_mode: 'fixed' | 'bidding';
          bidding_enabled: boolean;
          otp_trip_start_enabled: boolean;
          is_active: boolean;
        };
        Insert: Record<string, unknown>;
        Update: Record<string, unknown>;
        Relationships: EmptyRelationships;
      };
      rides: {
        Row: {
          id: string;
          code: string;
          rider_id: string;
          driver_id: string | null;
          market_id: string;
          status: string;
          pricing_mode: 'fixed' | 'bidding';
          distance_meters: number | null;
          estimated_fare_minor: number;
          final_fare_minor: number | null;
          payment_method: string;
          payment_status?: string;
          cash_confirmed_at?: string | null;
          otp_required: boolean;
          otp_code: string | null;
          tracking_token: string;
          rating?: number | null;
          rider_rated_at?: string | null;
          driver_rating?: number | null;
          driver_rated_at?: string | null;
          cancelled_by?: string | null;
          cancel_reason?: string | null;
          created_at: string;
          updated_at?: string;
        };
        Insert: Record<string, unknown>;
        Update: Record<string, unknown>;
        Relationships: EmptyRelationships;
      };
      ride_ratings: {
        Row: {
          id: string;
          ride_id: string;
          direction: 'rider_to_driver' | 'driver_to_rider';
          reviewer_id: string;
          reviewee_id: string;
          rating: number;
          comment: string | null;
          tags: string[];
          created_at: string;
          updated_at?: string;
        };
        Insert: Record<string, unknown>;
        Update: Record<string, unknown>;
        Relationships: EmptyRelationships;
      };
      fare_bids: {
        Row: {
          id: string;
          ride_id: string;
          driver_id: string;
          amount_minor: number;
          currency_code: string;
          status: string;
          counter_amount_minor: number | null;
          message: string | null;
          expires_at: string;
          created_at?: string;
          updated_at?: string;
        };
        Insert: Record<string, unknown>;
        Update: Record<string, unknown>;
        Relationships: EmptyRelationships;
      };
      food_orders: {
        Row: {
          id: string;
          code: string;
          rider_id: string;
          restaurant_id: string;
          driver_id: string | null;
          market_id: string;
          status: string;
          subtotal_minor: number;
          delivery_fee_minor: number;
          discount_minor: number;
          total_minor: number;
          payment_method: string;
          merged_batch_id: string | null;
          tracking_token: string;
          accepted_by?: string | null;
          partner_accepted_at?: string | null;
          driver_accepted_at?: string | null;
          ready_at?: string | null;
          cancel_available_at?: string | null;
          auto_cancel_at?: string | null;
          created_at: string;
          updated_at?: string;
        };
        Insert: Record<string, unknown>;
        Update: Record<string, unknown>;
        Relationships: EmptyRelationships;
      };
      restaurants: {
        Row: {
          id: string;
          name: string;
          address: string;
          is_open: boolean;
          is_approved: boolean;
          rating_avg: number;
          owner_id: string;
          market_id: string;
          currency_code: string;
          partner_plan_tier?: string;
        };
        Insert: Record<string, unknown>;
        Update: Record<string, unknown>;
        Relationships: EmptyRelationships;
      };
      menu_items: {
        Row: {
          id: string;
          restaurant_id: string;
          category_id?: string | null;
          catalogue_id?: string | null;
          name: string;
          is_available: boolean;
        };
        Insert: Record<string, unknown>;
        Update: Record<string, unknown>;
        Relationships: EmptyRelationships;
      };
      food_categories: {
        Row: {
          id: string;
          name: string;
          slug: string;
          description: string;
          image_url: string | null;
          is_active: boolean;
          sort_order: number;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          name: string;
          slug: string;
          description?: string;
          image_url?: string | null;
          is_active?: boolean;
          sort_order?: number;
        };
        Update: {
          id?: string;
          name?: string;
          slug?: string;
          description?: string;
          image_url?: string | null;
          is_active?: boolean;
          sort_order?: number;
        };
        Relationships: EmptyRelationships;
      };
      restaurant_discounts: {
        Row: {
          id: string;
          restaurant_id: string;
          menu_item_id: string | null;
          title: string;
          discount_type: 'percentage' | 'fixed';
          discount_value: number;
          min_order_minor: number;
          max_discount_minor: number | null;
          starts_at: string;
          expires_at: string;
          is_active: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          restaurant_id: string;
          menu_item_id?: string | null;
          title: string;
          discount_type?: 'percentage' | 'fixed';
          discount_value: number;
          min_order_minor?: number;
          max_discount_minor?: number | null;
          starts_at?: string;
          expires_at: string;
          is_active?: boolean;
        };
        Update: {
          title?: string;
          discount_type?: 'percentage' | 'fixed';
          discount_value?: number;
          min_order_minor?: number;
          max_discount_minor?: number | null;
          starts_at?: string;
          expires_at?: string;
          is_active?: boolean;
        };
        Relationships: EmptyRelationships;
      };
      menu_categories: {
        Row: {
          id: string;
          restaurant_id: string | null;
          name: string;
          sort_order: number;
        };
        Insert: {
          id?: string;
          restaurant_id?: string | null;
          name: string;
          sort_order?: number;
        };
        Update: {
          id?: string;
          restaurant_id?: string | null;
          name?: string;
          sort_order?: number;
        };
        Relationships: EmptyRelationships;
      };
      gamification_levels: {
        Row: {
          level: number;
          title: string;
          xp_required: number;
        };
        Insert: {
          level: number;
          title: string;
          xp_required: number;
        };
        Update: {
          level?: number;
          title?: string;
          xp_required?: number;
        };
        Relationships: EmptyRelationships;
      };
      gamification_badges: {
        Row: {
          id: string;
          slug: string;
          name: string;
          description: string;
          icon_url: string | null;
          xp_reward: number;
          criteria_key: string;
          criteria_threshold: number;
          is_active: boolean;
        };
        Insert: {
          id?: string;
          slug: string;
          name: string;
          description: string;
          icon_url?: string | null;
          xp_reward?: number;
          criteria_key: string;
          criteria_threshold: number;
          is_active?: boolean;
        };
        Update: {
          id?: string;
          slug?: string;
          name?: string;
          description?: string;
          icon_url?: string | null;
          xp_reward?: number;
          criteria_key?: string;
          criteria_threshold?: number;
          is_active?: boolean;
        };
        Relationships: EmptyRelationships;
      };
      promo_codes: {
        Row: {
          id: string;
          code: string;
          discount_type: 'percentage' | 'fixed';
          discount_value: number;
          applies_to: 'rides' | 'food' | 'both';
          market_ids: string[];
          zone_ids: string[];
          max_total_uses: number | null;
          max_uses_per_user: number;
          used_count: number;
          min_order_minor: number | null;
          max_discount_minor: number | null;
          starts_at: string;
          expires_at: string;
          is_active: boolean;
          created_at: string;
        };
        Insert: {
          id?: string;
          code: string;
          discount_type: 'percentage' | 'fixed';
          discount_value: number;
          applies_to?: 'rides' | 'food' | 'both';
          market_ids?: string[];
          zone_ids?: string[];
          max_total_uses?: number | null;
          max_uses_per_user?: number;
          used_count?: number;
          min_order_minor?: number | null;
          max_discount_minor?: number | null;
          starts_at: string;
          expires_at: string;
          is_active?: boolean;
          created_at?: string;
        };
        Update: Partial<Database['public']['Tables']['promo_codes']['Row']>;
        Relationships: EmptyRelationships;
      };
      intercity_routes: {
        Row: {
          id: string;
          market_id: string;
          name: string;
          origin_label: string;
          destination_label: string;
          origin: unknown;
          destination: unknown;
          base_fare_minor: number;
          is_active: boolean;
          created_at: string;
        };
        Insert: {
          id?: string;
          market_id: string;
          name: string;
          origin_label: string;
          destination_label: string;
          origin: unknown;
          destination: unknown;
          base_fare_minor: number;
          is_active?: boolean;
          created_at?: string;
        };
        Update: Partial<Database['public']['Tables']['intercity_routes']['Row']>;
        Relationships: EmptyRelationships;
      };
      subscription_plans: {
        Row: {
          id: string;
          name: string;
          interval: 'monthly' | 'yearly';
          price_minor: number;
          currency_code: string;
          currency_symbol: string;
          currency_decimal_places: number;
          ride_discount_percent: number;
          free_food_delivery: boolean;
          free_delivery_max_orders_per_month: number | null;
          market_ids: string[];
          features: string[];
          is_active: boolean;
          created_at: string;
        };
        Insert: {
          id?: string;
          name: string;
          interval: 'monthly' | 'yearly';
          price_minor: number;
          currency_code: string;
          currency_symbol: string;
          currency_decimal_places?: number;
          ride_discount_percent?: number;
          free_food_delivery?: boolean;
          free_delivery_max_orders_per_month?: number | null;
          market_ids?: string[];
          features?: string[];
          is_active?: boolean;
          created_at?: string;
        };
        Update: Partial<Database['public']['Tables']['subscription_plans']['Row']>;
        Relationships: EmptyRelationships;
      };
      vehicle_types: {
        Row: {
          id: string;
          name: string;
          slug: string;
          base_fare_minor: number;
          per_km_minor: number;
          per_minute_minor: number;
          min_fare_minor: number;
          is_active: boolean;
          sort_order: number;
        };
        Insert: Record<string, unknown>;
        Update: Record<string, unknown>;
        Relationships: EmptyRelationships;
      };
      merged_order_batches: {
        Row: {
          id: string;
          restaurant_id: string;
          driver_id: string | null;
          status: string;
          updated_at?: string;
        };
        Insert: Record<string, unknown>;
        Update: Record<string, unknown>;
        Relationships: EmptyRelationships;
      };
      drivers: {
        Row: {
          id: string;
          is_online: boolean;
          vehicle_label: string | null;
          rating_avg: number;
          last_location: unknown | null;
          last_location_at: string | null;
          heading: number | null;
          speed_mps: number | null;
          verification_status: 'unsubmitted' | 'pending' | 'approved' | 'rejected';
          documents_submitted_at: string | null;
          vehicle_submitted_at: string | null;
          service_kind: string | null;
          vehicle_make_model: string | null;
          vehicle_plate: string | null;
          vehicle_color: string | null;
          vehicle_photo_path: string | null;
          vehicle_answers: Record<string, string> | null;
        };
        Insert: Record<string, unknown>;
        Update: Record<string, unknown>;
        Relationships: EmptyRelationships;
      };
      driver_documents: {
        Row: {
          id: string;
          driver_id: string;
          doc_type: 'license' | 'id_card' | 'vehicle_registration' | 'insurance' | 'profile_photo';
          file_path: string;
          status: 'pending' | 'approved' | 'rejected' | 'expired';
          rejection_reason: string | null;
          expires_at: string | null;
          reviewed_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: Record<string, unknown>;
        Update: Record<string, unknown>;
        Relationships: EmptyRelationships;
      };
      support_messages: {
        Row: {
          id: string;
          ticket_id: string;
          sender_id: string;
          body: string;
          attachments: string[];
          created_at: string;
        };
        Insert: {
          id?: string;
          ticket_id: string;
          sender_id: string;
          body: string;
          attachments?: string[];
          created_at?: string;
        };
        Update: Partial<Database['public']['Tables']['support_messages']['Row']>;
        Relationships: EmptyRelationships;
      };
      ride_messages: {
        Row: {
          id: string;
          ride_id: string;
          sender_id: string;
          sender_role: 'rider' | 'driver' | 'system';
          body: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          ride_id: string;
          sender_id: string;
          sender_role: 'rider' | 'driver' | 'system';
          body: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          ride_id?: string;
          sender_id?: string;
          sender_role?: 'rider' | 'driver' | 'system';
          body?: string;
          created_at?: string;
        };
        Relationships: EmptyRelationships;
      };
      app_settings: {
        Row: {
          key: string;
          value: Json;
          updated_at: string;
        };
        Insert: {
          key: string;
          value: Json;
          updated_at?: string;
        };
        Update: {
          key?: string;
          value?: Json;
          updated_at?: string;
        };
        Relationships: EmptyRelationships;
      };
      cms_pages: {
        Row: {
          id: string;
          slug: string;
          title: string;
          body_markdown: string;
          locale: string;
          is_published: boolean;
          updated_at: string;
        };
        Insert: {
          id?: string;
          slug: string;
          title: string;
          body_markdown?: string;
          locale?: string;
          is_published?: boolean;
          updated_at?: string;
        };
        Update: {
          id?: string;
          slug?: string;
          title?: string;
          body_markdown?: string;
          locale?: string;
          is_published?: boolean;
          updated_at?: string;
        };
        Relationships: EmptyRelationships;
      };
      support_tickets: {
        Row: {
          id: string;
          code: string;
          user_id: string;
          assignee_id: string | null;
          subject: string;
          status: 'open' | 'pending' | 'escalated' | 'resolved' | 'closed';
          priority: string;
          related_type: 'ride' | 'food_order' | 'wallet' | 'other' | null;
          related_id: string | null;
          refund_status: 'none' | 'requested' | 'approved' | 'rejected' | 'processed';
          refund_amount_minor: number | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          code: string;
          user_id: string;
          assignee_id?: string | null;
          subject: string;
          status?: 'open' | 'pending' | 'escalated' | 'resolved' | 'closed';
          priority?: string;
          related_type?: 'ride' | 'food_order' | 'wallet' | 'other' | null;
          related_id?: string | null;
          refund_status?: 'none' | 'requested' | 'approved' | 'rejected' | 'processed';
          refund_amount_minor?: number | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Database['public']['Tables']['support_tickets']['Row']>;
        Relationships: EmptyRelationships;
      };
      disputes: {
        Row: {
          id: string;
          code: string;
          source: 'ride' | 'food' | 'ticket';
          ref_code: string;
          related_ride_id: string | null;
          related_food_order_id: string | null;
          related_ticket_id: string | null;
          rider_id: string | null;
          counterpart_id: string | null;
          rider_name: string;
          counterpart_name: string;
          status: 'open' | 'in_progress' | 'resolved';
          reason: string;
          note: string;
          opened_at: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          code: string;
          source: 'ride' | 'food' | 'ticket';
          ref_code: string;
          related_ride_id?: string | null;
          related_food_order_id?: string | null;
          related_ticket_id?: string | null;
          rider_id?: string | null;
          counterpart_id?: string | null;
          rider_name?: string;
          counterpart_name?: string;
          status?: 'open' | 'in_progress' | 'resolved';
          reason?: string;
          note?: string;
          opened_at?: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Database['public']['Tables']['disputes']['Row']>;
        Relationships: EmptyRelationships;
      };
      landing_leads: {
        Row: {
          id: string;
          name: string;
          email: string | null;
          phone: string | null;
          topic: string;
          message: string;
          status: string;
          source: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          name: string;
          email?: string | null;
          phone?: string | null;
          topic?: string;
          message: string;
          status?: string;
          source?: string;
        };
        Update: Partial<Database['public']['Tables']['landing_leads']['Row']>;
        Relationships: EmptyRelationships;
      };
      withdrawal_requests: {
        Row: {
          id: string;
          driver_id: string;
          amount_minor: number;
          currency_code: string;
          status: 'pending' | 'approved' | 'rejected' | 'paid';
          payout_method: string;
          payout_details: Json;
          processed_at: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          driver_id: string;
          amount_minor: number;
          currency_code: string;
          status?: 'pending' | 'approved' | 'rejected' | 'paid';
          payout_method: string;
          payout_details?: Json;
          processed_at?: string | null;
          created_at?: string;
        };
        Update: Partial<Database['public']['Tables']['withdrawal_requests']['Row']>;
        Relationships: EmptyRelationships;
      };
      restaurant_withdrawal_requests: {
        Row: {
          id: string;
          restaurant_id: string;
          amount_minor: number;
          currency_code: string;
          status: 'pending' | 'approved' | 'rejected' | 'paid';
          payout_method: string;
          payout_details: Json;
          review_note: string | null;
          processed_at: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          restaurant_id: string;
          amount_minor: number;
          currency_code: string;
          status?: 'pending' | 'approved' | 'rejected' | 'paid';
          payout_method: string;
          payout_details?: Json;
          review_note?: string | null;
          processed_at?: string | null;
          created_at?: string;
        };
        Update: Partial<Database['public']['Tables']['restaurant_withdrawal_requests']['Row']>;
        Relationships: EmptyRelationships;
      };
      reviews: {
        Row: {
          id: string;
          kind: 'driver' | 'rider' | 'restaurant';
          stars: number;
          comment: string | null;
          subject_name: string;
          from_name: string;
          ref_label: string;
          ref_code: string;
          ride_id: string | null;
          food_order_id: string | null;
          restaurant_id: string | null;
          subject_user_id: string | null;
          from_user_id: string | null;
          is_hidden: boolean;
          rated_at: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          kind: 'driver' | 'rider' | 'restaurant';
          stars: number;
          comment?: string | null;
          subject_name: string;
          from_name: string;
          ref_label?: string;
          ref_code?: string;
          ride_id?: string | null;
          food_order_id?: string | null;
          restaurant_id?: string | null;
          subject_user_id?: string | null;
          from_user_id?: string | null;
          is_hidden?: boolean;
          rated_at?: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Database['public']['Tables']['reviews']['Row']>;
        Relationships: EmptyRelationships;
      };
      marketing_campaigns: {
        Row: {
          id: string;
          title: string;
          message: string;
          audience: 'all' | 'riders' | 'drivers' | 'restaurants';
          market_id: string | null;
          timing: 'now' | 'schedule';
          frequency: string | null;
          send_at: string | null;
          custom_weekdays: string[];
          custom_dates: string[];
          estimated_recipients: number;
          status: 'draft' | 'scheduled' | 'sent';
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          title: string;
          message?: string;
          audience: 'all' | 'riders' | 'drivers' | 'restaurants';
          market_id?: string | null;
          timing: 'now' | 'schedule';
          frequency?: string | null;
          send_at?: string | null;
          custom_weekdays?: string[];
          custom_dates?: string[];
          estimated_recipients?: number;
          status?: 'draft' | 'scheduled' | 'sent';
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Database['public']['Tables']['marketing_campaigns']['Row']>;
        Relationships: EmptyRelationships;
      };
      referral_program_settings: {
        Row: {
          id: string;
          enabled: boolean;
          days_to_enter_code: number;
          rewards: Json;
          updated_at: string;
        };
        Insert: {
          id?: string;
          enabled?: boolean;
          days_to_enter_code?: number;
          rewards?: Json;
          updated_at?: string;
        };
        Update: Partial<Database['public']['Tables']['referral_program_settings']['Row']>;
        Relationships: EmptyRelationships;
      };
      referral_records: {
        Row: {
          id: string;
          code: string;
          inviter_user_id: string | null;
          invitee_user_id: string | null;
          inviter_name: string | null;
          inviter_phone: string | null;
          invitee_name: string | null;
          invitee_phone: string | null;
          reward_minor: number;
          currency_code: string;
          status: 'rewarded' | 'pending_first' | 'expired';
          market_id: string | null;
          market_name: string | null;
          joined_at: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          code: string;
          inviter_user_id?: string | null;
          invitee_user_id?: string | null;
          inviter_name?: string | null;
          inviter_phone?: string | null;
          invitee_name?: string | null;
          invitee_phone?: string | null;
          reward_minor?: number;
          currency_code?: string;
          status?: 'rewarded' | 'pending_first' | 'expired';
          market_id?: string | null;
          market_name?: string | null;
          joined_at?: string | null;
          created_at?: string;
        };
        Update: Partial<Database['public']['Tables']['referral_records']['Row']>;
        Relationships: EmptyRelationships;
      };
      hourly_ride_slots: {
        Row: {
          id: string;
          market_id: string;
          name: string;
          start_time: string;
          end_time: string;
          days_of_week: number[];
          base_fare_minor: number;
          capacity: number | null;
          is_active: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          market_id: string;
          name: string;
          start_time: string;
          end_time: string;
          days_of_week?: number[];
          base_fare_minor?: number;
          capacity?: number | null;
          is_active?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Database['public']['Tables']['hourly_ride_slots']['Row']>;
        Relationships: EmptyRelationships;
      };
      food_delivery_types: {
        Row: {
          id: string;
          code: string;
          name: string;
          description: string;
          is_active: boolean;
          sort_order: number;
          image_url: string | null;
          /** Pricing bands, regions, tax/commission — Admin UI extras */
          config: Json;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          code: string;
          name: string;
          description?: string;
          is_active?: boolean;
          sort_order?: number;
          image_url?: string | null;
          config?: Json;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Database['public']['Tables']['food_delivery_types']['Row']>;
        Relationships: EmptyRelationships;
      };
      audit_logs: {
        Row: {
          id: string;
          at: string;
          actor_id: string | null;
          admin_name: string | null;
          summary: string;
          event_key: string;
          record_type: string;
          record_id: string;
          record_label: string;
          record_path: string | null;
          changes: Json;
          request_meta: string | null;
        };
        Insert: {
          id?: string;
          at?: string;
          actor_id?: string | null;
          admin_name?: string | null;
          summary: string;
          event_key?: string;
          record_type?: string;
          record_id?: string;
          record_label?: string;
          record_path?: string | null;
          changes?: Json;
          request_meta?: string | null;
        };
        Update: Partial<Database['public']['Tables']['audit_logs']['Row']>;
        Relationships: EmptyRelationships;
      };
      system_health_checks: {
        Row: {
          id: string;
          component: string;
          status: 'ok' | 'degraded' | 'down';
          latency_ms: number | null;
          details: Json;
          checked_at: string;
          notes: string | null;
        };
        Insert: {
          id?: string;
          component: string;
          status: 'ok' | 'degraded' | 'down';
          latency_ms?: number | null;
          details?: Json;
          checked_at?: string;
          notes?: string | null;
        };
        Update: Partial<Database['public']['Tables']['system_health_checks']['Row']>;
        Relationships: EmptyRelationships;
      };
      wallet_transactions: {
        Row: {
          id: string;
          user_id: string;
          tx_type: 'credit' | 'debit';
          amount_minor: number;
          currency_code: string;
          reason: string;
          reference_type: string | null;
          reference_id: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          tx_type: 'credit' | 'debit';
          amount_minor: number;
          currency_code: string;
          reason: string;
          reference_type?: string | null;
          reference_id?: string | null;
          created_at?: string;
        };
        Update: Partial<Database['public']['Tables']['wallet_transactions']['Row']>;
        Relationships: EmptyRelationships;
      };
    };
    Views: {
      v_market_kpis: {
        Row: {
          market_id: string;
          market_name: string;
          currency_code: string;
          rides_completed_today: number;
          orders_delivered_today: number;
          drivers_online: number;
          restaurants_open: number;
          ride_fulfillment_rate_7d: number;
          ride_revenue_minor_today: number;
          food_revenue_minor_today: number;
        };
        Relationships: EmptyRelationships;
      };
    };
    Functions: {
      estimate_ride_fare: {
        Args: {
          p_market_id: string;
          p_vehicle_type_id: string;
          p_distance_meters: number;
          p_duration_seconds: number;
        };
        Returns: Record<string, unknown>[];
      };
      create_ride: {
        Args: {
          p_market_id: string;
          p_vehicle_type_id: string;
          p_stops: Json;
          p_payment_method: string;
          p_is_parcel?: boolean;
          p_is_intercity?: boolean;
          p_scheduled_at?: string | null;
          p_offered_fare_minor?: number | null;
          p_notes?: string | null;
        };
        Returns: Database['public']['Tables']['rides']['Row'];
      };
      admin_dispatch_ride: {
        Args: {
          p_market_id: string;
          p_vehicle_type_id: string;
          p_stops: Json;
          p_payment_method: string;
          p_is_parcel?: boolean;
          p_scheduled_at?: string | null;
          p_notes?: string | null;
          p_assign_driver_id?: string | null;
          p_estimated_fare_minor?: number | null;
          p_distance_meters?: number | null;
          p_duration_seconds?: number | null;
        };
        Returns: { id: string; code: string }[];
      };
      admin_list_live_drivers: {
        Args: Record<string, never>;
        Returns: {
          id: string;
          is_online: boolean;
          vehicle_label: string | null;
          last_location_at: string | null;
          lat: number | null;
          lng: number | null;
          first_name: string | null;
          last_name: string | null;
          phone: string | null;
        }[];
      };
      admin_finalize_driver: {
        Args: {
          p_user_id: string;
          p_market_id: string;
          p_first_name: string;
          p_last_name: string;
          p_phone: string;
          p_email?: string | null;
        };
        Returns: string;
      };
      admin_finalize_rider: {
        Args: {
          p_user_id: string;
          p_first_name: string;
          p_last_name: string;
          p_phone: string;
          p_email?: string | null;
          p_market_id?: string | null;
          p_is_active?: boolean;
        };
        Returns: string;
      };
      admin_update_rider: {
        Args: {
          p_rider_id: string;
          p_first_name: string;
          p_last_name: string;
          p_phone?: string | null;
          p_email?: string | null;
          p_is_active?: boolean;
        };
        Returns: string;
      };
      admin_update_driver: {
        Args: {
          p_driver_id: string;
          p_first_name: string;
          p_last_name: string;
          p_phone: string;
          p_email?: string | null;
          p_market_id?: string | null;
          p_password?: string | null;
        };
        Returns: string;
      };
      admin_set_driver_active: {
        Args: {
          p_driver_id: string;
          p_is_active: boolean;
        };
        Returns: string;
      };
      admin_delete_driver: {
        Args: {
          p_driver_id: string;
        };
        Returns: string;
      };
      admin_ops_map_center: {
        Args: Record<string, never>;
        Returns: {
          lat: number;
          lng: number;
          market_id: string;
          market_name: string;
        }[];
      };
      transition_ride: {
        Args: {
          p_ride_id: string;
          p_action: string;
          p_otp?: string | null;
          p_lat?: number | null;
          p_lng?: number | null;
          p_meta?: Json | null;
        };
        Returns: Database['public']['Tables']['rides']['Row'];
      };
      accept_ride: {
        Args: {
          p_ride_id: string;
          p_lat?: number | null;
          p_lng?: number | null;
        };
        Returns: Database['public']['Tables']['rides']['Row'];
      };
      driver_arrived: {
        Args: {
          p_ride_id: string;
          p_lat?: number | null;
          p_lng?: number | null;
        };
        Returns: Database['public']['Tables']['rides']['Row'];
      };
      start_ride: {
        Args: {
          p_ride_id: string;
          p_pin: string;
          p_lat?: number | null;
          p_lng?: number | null;
        };
        Returns: Database['public']['Tables']['rides']['Row'];
      };
      complete_ride: {
        Args: {
          p_ride_id: string;
          p_lat?: number | null;
          p_lng?: number | null;
        };
        Returns: Database['public']['Tables']['rides']['Row'];
      };
      cancel_ride: {
        Args: {
          p_ride_id: string;
          p_cancelled_by?: string | null;
          p_reason?: string | null;
        };
        Returns: Database['public']['Tables']['rides']['Row'];
      };
      submit_ride_rating: {
        Args: {
          p_ride_id: string;
          p_direction: string;
          p_rating: number;
          p_comment?: string | null;
          p_tags?: string[];
        };
        Returns: Database['public']['Tables']['rides']['Row'];
      };
      place_fare_bid: {
        Args: {
          p_ride_id: string;
          p_amount_minor: number;
          p_message?: string | null;
        };
        Returns: Record<string, unknown>;
      };
      accept_fare_bid: {
        Args: { p_ride_id: string; p_bid_id: string };
        Returns: Database['public']['Tables']['rides']['Row'];
      };
      validate_promo: {
        Args: {
          p_code: string;
          p_context: string;
          p_market_id: string;
          p_zone_id?: string | null;
          p_subtotal_minor?: number;
        };
        Returns: Record<string, unknown>[];
      };
      create_or_attach_merge_batch: {
        Args: { p_order_id: string };
        Returns: Record<string, unknown>;
      };
      apply_city_pricing_template: {
        Args: {
          p_template_code: string;
          p_market_name: string;
          p_slug: string;
          p_country_code: string;
          p_lng: number;
          p_lat: number;
          p_timezone?: string;
        };
        Returns: string;
      };
      track_ride_by_token: {
        Args: { p_token: string };
        Returns: Json;
      };
      track_order_by_token: {
        Args: { p_token: string };
        Returns: Json;
      };
      admin_finalize_staff: {
        Args: {
          p_user_id: string;
          p_role: string;
          p_first_name: string;
          p_last_name: string;
          p_email: string;
          p_is_active?: boolean;
          p_staff_role_key?: string | null;
          p_permission_ids?: unknown;
        };
        Returns: string;
      };
      admin_update_staff: {
        Args: {
          p_user_id: string;
          p_role: string;
          p_first_name: string;
          p_last_name: string;
          p_email: string;
          p_is_active?: boolean;
          p_staff_role_key?: string | null;
          p_permission_ids?: unknown;
        };
        Returns: string;
      };
      admin_deactivate_staff: {
        Args: { p_user_id: string };
        Returns: string;
      };
      driver_food_eligibility: {
        Args: { p_driver_id?: string };
        Returns: Json;
      };
      list_claimable_food_orders: {
        Args: { p_limit?: number };
        Returns: Json;
      };
      driver_claim_food_order: {
        Args: { p_order_id: string };
        Returns: Json;
      };
      partner_claim_food_order: {
        Args: { p_order_id: string };
        Returns: Json;
      };
      partner_mark_food_ready: {
        Args: { p_order_id: string };
        Returns: Json;
      };
      rider_cancel_food_order: {
        Args: { p_order_id: string };
        Returns: Json;
      };
      driver_pickup_food_order: {
        Args: { p_order_id: string };
        Returns: Json;
      };
      driver_complete_food_order: {
        Args: { p_order_id: string };
        Returns: Json;
      };
      list_my_active_food_orders: {
        Args: { p_limit?: number };
        Returns: Json;
      };
      job_auto_cancel_stale_food_orders: {
        Args: Record<string, never>;
        Returns: number;
      };
      partner_request_membership: {
        Args: { p_tier: string; p_note?: string | null };
        Returns: Json;
      };
      admin_approve_membership: {
        Args: { p_request_id: string; p_days?: number; p_admin_note?: string | null };
        Returns: Json;
      };
      admin_reject_membership: {
        Args: { p_request_id: string; p_admin_note?: string | null };
        Returns: Json;
      };
      admin_update_partner_membership: {
        Args: {
          p_restaurant_id: string;
          p_tier: string;
          p_status: string;
          p_registered_at?: string | null;
          p_expires_at?: string | null;
          p_reissue_voucher?: boolean;
        };
        Returns: Json;
      };
      job_expire_partner_memberships: {
        Args: Record<string, never>;
        Returns: number;
      };
      restaurant_has_active_paid_plan: {
        Args: { p_restaurant_id: string };
        Returns: boolean;
      };
      claim_voucher: {
        Args: { p_code: string };
        Returns: Json;
      };
      list_my_vouchers: {
        Args: Record<string, never>;
        Returns: Json;
      };
      preview_vouchers_for_cart: {
        Args: { p_restaurant_id: string; p_subtotal_minor: number };
        Returns: Json;
      };
      reserve_order_voucher: {
        Args: { p_order_id: string; p_user_voucher_id: string };
        Returns: Json;
      };
      partner_create_store_promo: {
        Args: {
          p_title: string;
          p_discount_type: string;
          p_discount_value: number;
          p_min_order_minor: number;
          p_valid_from: string;
          p_valid_to: string;
          p_total_quantity?: number | null;
          p_max_uses_per_rider: number;
          p_terms: string;
        };
        Returns: Json;
      };
      list_store_promos_for_rider: {
        Args: { p_restaurant_id: string };
        Returns: Json;
      };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
}
