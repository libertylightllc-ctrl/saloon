export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  graphql_public: {
    Tables: {
      [_ in never]: never;
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      graphql: {
        Args: { extensions?: Json; operationName?: string; query?: string; variables?: Json };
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
  public: {
    Tables: {
      access_history: {
        Row: {
          business_id: string;
          created_at: string;
          device: string | null;
          event: string;
          id: string;
          member_id: string | null;
        };
        Insert: {
          business_id: string;
          created_at?: string;
          device?: string | null;
          event: string;
          id?: string;
          member_id?: string | null;
        };
        Update: {
          business_id?: string;
          created_at?: string;
          device?: string | null;
          event?: string;
          id?: string;
          member_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'access_history_business_id_fkey';
            columns: ['business_id'];
            isOneToOne: false;
            referencedRelation: 'businesses';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'access_history_member_id_fkey';
            columns: ['member_id'];
            isOneToOne: false;
            referencedRelation: 'members';
            referencedColumns: ['id'];
          },
        ];
      };
      account_deletions: {
        Row: {
          claimed_at: string | null;
          created_at: string;
          created_by: string | null;
          delete_after: string;
          ended_at: string | null;
          id: string;
          outcome: string | null;
          reason: string;
          user_id: string;
          warning_email: string | null;
          who: string;
          deletion_due_at: string | null;
        };
        Insert: {
          claimed_at?: string | null;
          created_at?: string;
          created_by?: string | null;
          delete_after: string;
          ended_at?: string | null;
          id?: string;
          outcome?: string | null;
          reason: string;
          user_id: string;
          warning_email?: string | null;
          who: string;
        };
        Update: {
          claimed_at?: string | null;
          created_at?: string;
          created_by?: string | null;
          delete_after?: string;
          ended_at?: string | null;
          id?: string;
          outcome?: string | null;
          reason?: string;
          user_id?: string;
          warning_email?: string | null;
          who?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'account_deletions_warning_email_fkey';
            columns: ['warning_email'];
            isOneToOne: false;
            referencedRelation: 'owner_emails';
            referencedColumns: ['id'];
          },
        ];
      };
      accounts: {
        Row: {
          business_id: string;
          code: string;
          id: string;
          name: string;
          system_key: string | null;
          type: Database['public']['Enums']['account_type'];
        };
        Insert: {
          business_id: string;
          code: string;
          id?: string;
          name: string;
          system_key?: string | null;
          type: Database['public']['Enums']['account_type'];
        };
        Update: {
          business_id?: string;
          code?: string;
          id?: string;
          name?: string;
          system_key?: string | null;
          type?: Database['public']['Enums']['account_type'];
        };
        Relationships: [
          {
            foreignKeyName: 'accounts_business_id_fkey';
            columns: ['business_id'];
            isOneToOne: false;
            referencedRelation: 'businesses';
            referencedColumns: ['id'];
          },
        ];
      };
      advanced_features: {
        Row: {
          feature: string;
          sort: number;
        };
        Insert: {
          feature: string;
          sort?: number;
        };
        Update: {
          feature?: string;
          sort?: number;
        };
        Relationships: [];
      };
      appointment_options: {
        Row: {
          appointment_id: string;
          business_id: string;
          id: string;
          minutes: number;
          name_snapshot: string;
          option_id: string;
          price_minor: number;
          service_id: string;
        };
        Insert: {
          appointment_id: string;
          business_id: string;
          id?: string;
          minutes: number;
          name_snapshot: string;
          option_id: string;
          price_minor: number;
          service_id: string;
        };
        Update: {
          appointment_id?: string;
          business_id?: string;
          id?: string;
          minutes?: number;
          name_snapshot?: string;
          option_id?: string;
          price_minor?: number;
          service_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'appointment_options_appointment_id_fkey';
            columns: ['appointment_id'];
            isOneToOne: false;
            referencedRelation: 'appointments';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'appointment_options_business_id_fkey';
            columns: ['business_id'];
            isOneToOne: false;
            referencedRelation: 'businesses';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'appointment_options_option_id_fkey';
            columns: ['option_id'];
            isOneToOne: false;
            referencedRelation: 'service_options';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'appointment_options_service_id_fkey';
            columns: ['service_id'];
            isOneToOne: false;
            referencedRelation: 'services';
            referencedColumns: ['id'];
          },
        ];
      };
      appointment_services: {
        Row: {
          appointment_id: string;
          duration_min: number;
          employee_id: string | null;
          id: string;
          name_snapshot: string;
          price_minor: number;
          service_id: string;
        };
        Insert: {
          appointment_id: string;
          duration_min: number;
          employee_id?: string | null;
          id?: string;
          name_snapshot: string;
          price_minor: number;
          service_id: string;
        };
        Update: {
          appointment_id?: string;
          duration_min?: number;
          employee_id?: string | null;
          id?: string;
          name_snapshot?: string;
          price_minor?: number;
          service_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'appointment_services_appointment_id_fkey';
            columns: ['appointment_id'];
            isOneToOne: false;
            referencedRelation: 'appointment_blocks';
            referencedColumns: ['appointment_id'];
          },
          {
            foreignKeyName: 'appointment_services_appointment_id_fkey';
            columns: ['appointment_id'];
            isOneToOne: false;
            referencedRelation: 'appointments';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'appointment_services_employee_id_fkey';
            columns: ['employee_id'];
            isOneToOne: false;
            referencedRelation: 'employees';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'appointment_services_service_id_fkey';
            columns: ['service_id'];
            isOneToOne: false;
            referencedRelation: 'services';
            referencedColumns: ['id'];
          },
        ];
      };
      appointments: {
        Row: {
          approval: string | null;
          approval_until: string | null;
          bath_ended_at: string | null;
          bath_min: number | null;
          bath_started_at: string | null;
          bather_any: boolean;
          bather_id: string | null;
          booking_token: string | null;
          branch_id: string;
          business_date: string;
          business_id: string;
          cancel_reason: string | null;
          cancelled_by: string | null;
          checked_in_at: string | null;
          completed_at: string | null;
          created_at: string;
          created_by: string | null;
          customer_id: string | null;
          customer_name: string | null;
          deposit_method: Database['public']['Enums']['payment_method'] | null;
          deposit_minor: number;
          deposit_status: Database['public']['Enums']['deposit_status'];
          duration_min: number;
          employee_id: string | null;
          free_from_min: number | null;
          free_min: number | null;
          groom_started_at: string | null;
          groomer_any: boolean;
          group_id: string | null;
          id: string;
          import_id: string | null;
          language: string | null;
          let_in_by: string | null;
          let_in_reason: string | null;
          notes: string | null;
          pet_coat: string | null;
          pet_id: string | null;
          pet_size: string | null;
          picked_up_at: string | null;
          policy_at: string | null;
          policy_id: string | null;
          ready_at: string | null;
          room_id: string | null;
          sale_id: string | null;
          scheduled_at: string;
          series_id: string | null;
          source: Database['public']['Enums']['appointment_source'];
          started_at: string | null;
          status: Database['public']['Enums']['appointment_status'];
          updated_at: string;
          wait_notified_at: string | null;
          alert_key: string | null;
          booked_bath_min: number | null;
          booking_hours_problem: string | null;
          booking_messenger: {
            active: boolean;
            business_id: string;
            created_at: string;
            default_branch_id: string | null;
            display_name: string;
            id: string;
            phone: string | null;
            role: Database['public']['Enums']['member_role'];
            user_id: string;
            username: string | null;
          } | null;
          booking_people: string | null;
          booking_pets: Json | null;
          customer_may_change: boolean | null;
          group_has_no_show: boolean | null;
          keep_group_deposit: {
            bath_ended_at: string | null;
            bath_min: number | null;
            bath_started_at: string | null;
            bather_any: boolean;
            bather_id: string | null;
            booking_token: string | null;
            branch_id: string;
            business_date: string;
            business_id: string;
            cancel_reason: string | null;
            cancelled_by: string | null;
            checked_in_at: string | null;
            completed_at: string | null;
            created_at: string;
            created_by: string | null;
            customer_id: string | null;
            customer_name: string | null;
            deposit_method: Database['public']['Enums']['payment_method'] | null;
            deposit_minor: number;
            deposit_status: Database['public']['Enums']['deposit_status'];
            duration_min: number;
            employee_id: string | null;
            groom_started_at: string | null;
            groomer_any: boolean;
            group_id: string | null;
            id: string;
            import_id: string | null;
            language: string | null;
            let_in_by: string | null;
            let_in_reason: string | null;
            notes: string | null;
            pet_coat: string | null;
            pet_id: string | null;
            pet_size: string | null;
            picked_up_at: string | null;
          policy_at: string | null;
          policy_id: string | null;
            ready_at: string | null;
            room_id: string | null;
            sale_id: string | null;
            scheduled_at: string;
            source: Database['public']['Enums']['appointment_source'];
            started_at: string | null;
            status: Database['public']['Enums']['appointment_status'];
            updated_at: string;
            wait_notified_at: string | null;
          } | null;
          salon_changed_hours: boolean | null;
          shares_visit: boolean | null;
        };
        Insert: {
          approval?: string | null;
          approval_until?: string | null;
          bath_ended_at?: string | null;
          bath_min?: number | null;
          bath_started_at?: string | null;
          bather_any?: boolean;
          bather_id?: string | null;
          booking_token?: string | null;
          branch_id: string;
          business_date: string;
          business_id: string;
          cancel_reason?: string | null;
          cancelled_by?: string | null;
          checked_in_at?: string | null;
          completed_at?: string | null;
          created_at?: string;
          created_by?: string | null;
          customer_id?: string | null;
          customer_name?: string | null;
          deposit_method?: Database['public']['Enums']['payment_method'] | null;
          deposit_minor?: number;
          deposit_status?: Database['public']['Enums']['deposit_status'];
          duration_min?: number;
          employee_id?: string | null;
          free_from_min?: number | null;
          free_min?: number | null;
          groom_started_at?: string | null;
          groomer_any?: boolean;
          group_id?: string | null;
          id?: string;
          import_id?: string | null;
          language?: string | null;
          let_in_by?: string | null;
          let_in_reason?: string | null;
          notes?: string | null;
          pet_coat?: string | null;
          pet_id?: string | null;
          pet_size?: string | null;
          picked_up_at?: string | null;
          policy_at?: string | null;
          policy_id?: string | null;
          ready_at?: string | null;
          room_id?: string | null;
          sale_id?: string | null;
          scheduled_at: string;
          series_id?: string | null;
          source: Database['public']['Enums']['appointment_source'];
          started_at?: string | null;
          status: Database['public']['Enums']['appointment_status'];
          updated_at?: string;
          wait_notified_at?: string | null;
        };
        Update: {
          approval?: string | null;
          approval_until?: string | null;
          bath_ended_at?: string | null;
          bath_min?: number | null;
          bath_started_at?: string | null;
          bather_any?: boolean;
          bather_id?: string | null;
          booking_token?: string | null;
          branch_id?: string;
          business_date?: string;
          business_id?: string;
          cancel_reason?: string | null;
          cancelled_by?: string | null;
          checked_in_at?: string | null;
          completed_at?: string | null;
          created_at?: string;
          created_by?: string | null;
          customer_id?: string | null;
          customer_name?: string | null;
          deposit_method?: Database['public']['Enums']['payment_method'] | null;
          deposit_minor?: number;
          deposit_status?: Database['public']['Enums']['deposit_status'];
          duration_min?: number;
          employee_id?: string | null;
          free_from_min?: number | null;
          free_min?: number | null;
          groom_started_at?: string | null;
          groomer_any?: boolean;
          group_id?: string | null;
          id?: string;
          import_id?: string | null;
          language?: string | null;
          let_in_by?: string | null;
          let_in_reason?: string | null;
          notes?: string | null;
          pet_coat?: string | null;
          pet_id?: string | null;
          pet_size?: string | null;
          picked_up_at?: string | null;
          policy_at?: string | null;
          policy_id?: string | null;
          ready_at?: string | null;
          room_id?: string | null;
          sale_id?: string | null;
          scheduled_at?: string;
          series_id?: string | null;
          source?: Database['public']['Enums']['appointment_source'];
          started_at?: string | null;
          status?: Database['public']['Enums']['appointment_status'];
          updated_at?: string;
          wait_notified_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'appointments_policy_id_fkey';
            columns: ['policy_id'];
            isOneToOne: false;
            referencedRelation: 'booking_policies';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'appointments_series_id_fkey';
            columns: ['series_id'];
            isOneToOne: false;
            referencedRelation: 'booking_series';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'appointments_branch_id_fkey';
            columns: ['branch_id'];
            isOneToOne: false;
            referencedRelation: 'branches';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'appointments_business_id_fkey';
            columns: ['business_id'];
            isOneToOne: false;
            referencedRelation: 'businesses';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'appointments_created_by_fkey';
            columns: ['created_by'];
            isOneToOne: false;
            referencedRelation: 'members';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'appointments_customer_id_fkey';
            columns: ['customer_id'];
            isOneToOne: false;
            referencedRelation: 'customers';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'appointments_employee_id_fkey';
            columns: ['employee_id'];
            isOneToOne: false;
            referencedRelation: 'employees';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'appointments_group_id_fkey';
            columns: ['group_id'];
            isOneToOne: false;
            referencedRelation: 'booking_groups';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'appointments_import_id_fkey';
            columns: ['import_id'];
            isOneToOne: false;
            referencedRelation: 'imports';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'appointments_let_in_by_fkey';
            columns: ['let_in_by'];
            isOneToOne: false;
            referencedRelation: 'members';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'appointments_pet_id_fkey';
            columns: ['pet_id'];
            isOneToOne: false;
            referencedRelation: 'pets';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'appointments_room_id_fkey';
            columns: ['room_id'];
            isOneToOne: false;
            referencedRelation: 'rooms';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'appointments_sale_fk';
            columns: ['sale_id'];
            isOneToOne: false;
            referencedRelation: 'sales';
            referencedColumns: ['id'];
          },
        ];
      };
      approvals: {
        Row: {
          action: string;
          amount: number | null;
          approved_by: string | null;
          approved_name: string;
          branch_id: string;
          business_id: string;
          created_at: string;
          details: NonNullable<Json>;
          expires_at: string | null;
          id: string;
          limit_amount: number | null;
          method: string;
          reason: string | null;
          ref_id: string | null;
          ref_type: string | null;
          requested_by: string | null;
          requested_name: string;
          used_at: string | null;
        };
        Insert: {
          action: string;
          amount?: number | null;
          approved_by?: string | null;
          approved_name: string;
          branch_id: string;
          business_id: string;
          created_at?: string;
          details?: NonNullable<Json>;
          expires_at?: string | null;
          id?: string;
          limit_amount?: number | null;
          method: string;
          reason?: string | null;
          ref_id?: string | null;
          ref_type?: string | null;
          requested_by?: string | null;
          requested_name: string;
          used_at?: string | null;
        };
        Update: {
          action?: string;
          amount?: number | null;
          approved_by?: string | null;
          approved_name?: string;
          branch_id?: string;
          business_id?: string;
          created_at?: string;
          details?: NonNullable<Json>;
          expires_at?: string | null;
          id?: string;
          limit_amount?: number | null;
          method?: string;
          reason?: string | null;
          ref_id?: string | null;
          ref_type?: string | null;
          requested_by?: string | null;
          requested_name?: string;
          used_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'approvals_approved_by_fkey';
            columns: ['approved_by'];
            isOneToOne: false;
            referencedRelation: 'members';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'approvals_branch_id_fkey';
            columns: ['branch_id'];
            isOneToOne: false;
            referencedRelation: 'branches';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'approvals_business_id_fkey';
            columns: ['business_id'];
            isOneToOne: false;
            referencedRelation: 'businesses';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'approvals_requested_by_fkey';
            columns: ['requested_by'];
            isOneToOne: false;
            referencedRelation: 'members';
            referencedColumns: ['id'];
          },
        ];
      };
      attendance: {
        Row: {
          branch_id: string;
          business_date: string;
          business_id: string;
          clock_in: string;
          clock_in_by: string | null;
          clock_out: string | null;
          clock_out_by: string | null;
          created_at: string;
          employee_id: string;
          id: string;
          late: boolean;
          late_minutes: number;
          no_clock_out: boolean;
        };
        Insert: {
          branch_id: string;
          business_date: string;
          business_id: string;
          clock_in: string;
          clock_in_by?: string | null;
          clock_out?: string | null;
          clock_out_by?: string | null;
          created_at?: string;
          employee_id: string;
          id?: string;
          late?: boolean;
          late_minutes?: number;
          no_clock_out?: boolean;
        };
        Update: {
          branch_id?: string;
          business_date?: string;
          business_id?: string;
          clock_in?: string;
          clock_in_by?: string | null;
          clock_out?: string | null;
          clock_out_by?: string | null;
          created_at?: string;
          employee_id?: string;
          id?: string;
          late?: boolean;
          late_minutes?: number;
          no_clock_out?: boolean;
        };
        Relationships: [
          {
            foreignKeyName: 'attendance_branch_id_fkey';
            columns: ['branch_id'];
            isOneToOne: false;
            referencedRelation: 'branches';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'attendance_business_id_fkey';
            columns: ['business_id'];
            isOneToOne: false;
            referencedRelation: 'businesses';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'attendance_clock_in_by_fkey';
            columns: ['clock_in_by'];
            isOneToOne: false;
            referencedRelation: 'members';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'attendance_clock_out_by_fkey';
            columns: ['clock_out_by'];
            isOneToOne: false;
            referencedRelation: 'members';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'attendance_employee_id_fkey';
            columns: ['employee_id'];
            isOneToOne: false;
            referencedRelation: 'employees';
            referencedColumns: ['id'];
          },
        ];
      };
      attendance_breaks: {
        Row: {
          attendance_id: string;
          branch_id: string;
          business_id: string;
          created_at: string;
          ended_at: string | null;
          ended_by: string | null;
          id: string;
          started_at: string;
          started_by: string | null;
        };
        Insert: {
          attendance_id: string;
          branch_id: string;
          business_id: string;
          created_at?: string;
          ended_at?: string | null;
          ended_by?: string | null;
          id?: string;
          started_at: string;
          started_by?: string | null;
        };
        Update: {
          attendance_id?: string;
          branch_id?: string;
          business_id?: string;
          created_at?: string;
          ended_at?: string | null;
          ended_by?: string | null;
          id?: string;
          started_at?: string;
          started_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'attendance_breaks_attendance_id_fkey';
            columns: ['attendance_id'];
            isOneToOne: false;
            referencedRelation: 'attendance';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'attendance_breaks_branch_id_fkey';
            columns: ['branch_id'];
            isOneToOne: false;
            referencedRelation: 'branches';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'attendance_breaks_business_id_fkey';
            columns: ['business_id'];
            isOneToOne: false;
            referencedRelation: 'businesses';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'attendance_breaks_ended_by_fkey';
            columns: ['ended_by'];
            isOneToOne: false;
            referencedRelation: 'members';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'attendance_breaks_started_by_fkey';
            columns: ['started_by'];
            isOneToOne: false;
            referencedRelation: 'members';
            referencedColumns: ['id'];
          },
        ];
      };
      audit_log: {
        Row: {
          action: string;
          actor_member_id: string | null;
          after: Json | null;
          before: Json | null;
          branch_id: string | null;
          business_id: string;
          created_at: string;
          entity_id: string | null;
          entity_type: string;
          id: string;
          summary: string;
        };
        Insert: {
          action: string;
          actor_member_id?: string | null;
          after?: Json | null;
          before?: Json | null;
          branch_id?: string | null;
          business_id: string;
          created_at?: string;
          entity_id?: string | null;
          entity_type: string;
          id?: string;
          summary: string;
        };
        Update: {
          action?: string;
          actor_member_id?: string | null;
          after?: Json | null;
          before?: Json | null;
          branch_id?: string | null;
          business_id?: string;
          created_at?: string;
          entity_id?: string | null;
          entity_type?: string;
          id?: string;
          summary?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'audit_log_actor_member_id_fkey';
            columns: ['actor_member_id'];
            isOneToOne: false;
            referencedRelation: 'members';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'audit_log_branch_id_fkey';
            columns: ['branch_id'];
            isOneToOne: false;
            referencedRelation: 'branches';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'audit_log_business_id_fkey';
            columns: ['business_id'];
            isOneToOne: false;
            referencedRelation: 'businesses';
            referencedColumns: ['id'];
          },
        ];
      };
      booking_groups: {
        Row: {
          branch_id: string;
          business_id: string;
          created_at: string;
          customer_id: string | null;
          guests: number | null;
          how: string;
          id: string;
          token: string;
        };
        Insert: {
          branch_id: string;
          business_id: string;
          created_at?: string;
          customer_id?: string | null;
          guests?: number | null;
          how: string;
          id?: string;
          token?: string;
        };
        Update: {
          branch_id?: string;
          business_id?: string;
          created_at?: string;
          customer_id?: string | null;
          guests?: number | null;
          how?: string;
          id?: string;
          token?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'booking_groups_branch_id_fkey';
            columns: ['branch_id'];
            isOneToOne: false;
            referencedRelation: 'branches';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'booking_groups_business_id_fkey';
            columns: ['business_id'];
            isOneToOne: false;
            referencedRelation: 'businesses';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'booking_groups_customer_id_fkey';
            columns: ['customer_id'];
            isOneToOne: false;
            referencedRelation: 'customers';
            referencedColumns: ['id'];
          },
        ];
      };
      booking_messages: {
        Row: {
          appointment_id: string;
          branch_id: string;
          business_id: string;
          id: string;
          kind: string;
          language: string;
          sent_at: string;
          sent_by: string | null;
        };
        Insert: {
          appointment_id: string;
          branch_id: string;
          business_id: string;
          id?: string;
          kind: string;
          language: string;
          sent_at?: string;
          sent_by?: string | null;
        };
        Update: {
          appointment_id?: string;
          branch_id?: string;
          business_id?: string;
          id?: string;
          kind?: string;
          language?: string;
          sent_at?: string;
          sent_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'booking_messages_appointment_id_fkey';
            columns: ['appointment_id'];
            isOneToOne: false;
            referencedRelation: 'appointment_blocks';
            referencedColumns: ['appointment_id'];
          },
          {
            foreignKeyName: 'booking_messages_appointment_id_fkey';
            columns: ['appointment_id'];
            isOneToOne: false;
            referencedRelation: 'appointments';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'booking_messages_branch_id_fkey';
            columns: ['branch_id'];
            isOneToOne: false;
            referencedRelation: 'branches';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'booking_messages_business_id_fkey';
            columns: ['business_id'];
            isOneToOne: false;
            referencedRelation: 'businesses';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'booking_messages_sent_by_fkey';
            columns: ['sent_by'];
            isOneToOne: false;
            referencedRelation: 'members';
            referencedColumns: ['id'];
          },
        ];
      };
      booking_old_links: {
        Row: {
          branch_id: string;
          replaced_at: string;
          slug: string;
        };
        Insert: {
          branch_id: string;
          replaced_at?: string;
          slug: string;
        };
        Update: {
          branch_id?: string;
          replaced_at?: string;
          slug?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'booking_old_links_branch_id_fkey';
            columns: ['branch_id'];
            isOneToOne: false;
            referencedRelation: 'branches';
            referencedColumns: ['id'];
          },
        ];
      };
      booking_policies: {
        Row: {
          active: boolean;
          branch_id: string;
          business_id: string;
          created_at: string;
          created_by: string | null;
          id: string;
          language: string;
          words: string;
        };
        Insert: {
          active?: boolean;
          branch_id: string;
          business_id: string;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          language: string;
          words: string;
        };
        Update: {
          active?: boolean;
          branch_id?: string;
          business_id?: string;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          language?: string;
          words?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'booking_policies_branch_id_fkey';
            columns: ['branch_id'];
            isOneToOne: false;
            referencedRelation: 'branches';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'booking_policies_business_id_fkey';
            columns: ['business_id'];
            isOneToOne: false;
            referencedRelation: 'businesses';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'booking_policies_created_by_fkey';
            columns: ['created_by'];
            isOneToOne: false;
            referencedRelation: 'members';
            referencedColumns: ['id'];
          },
        ];
      };
      booking_rules: {
        Row: {
          answer_hours: number;
          approve_first: boolean;
          branch_id: string;
          business_id: string;
          days_ahead: number;
          groups_on: boolean;
          min_notice_min: number;
          policy_on: boolean;
          updated_at: string;
          waitlist_on: boolean;
        };
        Insert: {
          answer_hours?: number;
          approve_first?: boolean;
          branch_id: string;
          business_id: string;
          days_ahead?: number;
          groups_on?: boolean;
          min_notice_min?: number;
          policy_on?: boolean;
          updated_at?: string;
          waitlist_on?: boolean;
        };
        Update: {
          answer_hours?: number;
          approve_first?: boolean;
          branch_id?: string;
          business_id?: string;
          days_ahead?: number;
          groups_on?: boolean;
          min_notice_min?: number;
          policy_on?: boolean;
          updated_at?: string;
          waitlist_on?: boolean;
        };
        Relationships: [
          {
            foreignKeyName: 'booking_rules_branch_id_fkey';
            columns: ['branch_id'];
            isOneToOne: true;
            referencedRelation: 'branches';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'booking_rules_business_id_fkey';
            columns: ['business_id'];
            isOneToOne: false;
            referencedRelation: 'businesses';
            referencedColumns: ['id'];
          },
        ];
      };
      booking_series: {
        Row: {
          branch_id: string;
          business_id: string;
          created_at: string;
          created_by: string | null;
          every_weeks: number;
          id: string;
          visits: number;
        };
        Insert: {
          branch_id: string;
          business_id: string;
          created_at?: string;
          created_by?: string | null;
          every_weeks: number;
          id?: string;
          visits: number;
        };
        Update: {
          branch_id?: string;
          business_id?: string;
          created_at?: string;
          created_by?: string | null;
          every_weeks?: number;
          id?: string;
          visits?: number;
        };
        Relationships: [
          {
            foreignKeyName: 'booking_series_branch_id_fkey';
            columns: ['branch_id'];
            isOneToOne: false;
            referencedRelation: 'branches';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'booking_series_business_id_fkey';
            columns: ['business_id'];
            isOneToOne: false;
            referencedRelation: 'businesses';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'booking_series_created_by_fkey';
            columns: ['created_by'];
            isOneToOne: false;
            referencedRelation: 'members';
            referencedColumns: ['id'];
          },
        ];
      };
      branch_breaks: {
        Row: {
          branch_id: string;
          business_id: string;
          created_at: string;
          created_by: string | null;
          employee_id: string | null;
          from_min: number;
          id: string;
          key: string;
          name: string | null;
          removed_at: string | null;
          to_min: number;
          weekdays: number[];
        };
        Insert: {
          branch_id: string;
          business_id: string;
          created_at?: string;
          created_by?: string | null;
          employee_id?: string | null;
          from_min: number;
          id?: string;
          key: string;
          name?: string | null;
          removed_at?: string | null;
          to_min: number;
          weekdays: number[];
        };
        Update: {
          branch_id?: string;
          business_id?: string;
          created_at?: string;
          created_by?: string | null;
          employee_id?: string | null;
          from_min?: number;
          id?: string;
          key?: string;
          name?: string | null;
          removed_at?: string | null;
          to_min?: number;
          weekdays?: number[];
        };
        Relationships: [
          {
            foreignKeyName: 'branch_breaks_branch_id_fkey';
            columns: ['branch_id'];
            isOneToOne: false;
            referencedRelation: 'branches';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'branch_breaks_business_id_fkey';
            columns: ['business_id'];
            isOneToOne: false;
            referencedRelation: 'businesses';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'branch_breaks_created_by_fkey';
            columns: ['created_by'];
            isOneToOne: false;
            referencedRelation: 'members';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'branch_breaks_employee_id_fkey';
            columns: ['employee_id'];
            isOneToOne: false;
            referencedRelation: 'employees';
            referencedColumns: ['id'];
          },
        ];
      };
      branch_day_rules: {
        Row: {
          branch_id: string;
          business_id: string;
          day_end_min: number;
          from_date: string;
          set_at: string;
          set_by: string | null;
          timezone: string | null;
        };
        Insert: {
          branch_id: string;
          business_id: string;
          day_end_min?: number;
          from_date: string;
          set_at?: string;
          set_by?: string | null;
          timezone?: string | null;
        };
        Update: {
          branch_id?: string;
          business_id?: string;
          day_end_min?: number;
          from_date?: string;
          set_at?: string;
          set_by?: string | null;
          timezone?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'branch_day_rules_branch_id_fkey';
            columns: ['branch_id'];
            isOneToOne: false;
            referencedRelation: 'branches';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'branch_day_rules_business_id_fkey';
            columns: ['business_id'];
            isOneToOne: false;
            referencedRelation: 'businesses';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'branch_day_rules_set_by_fkey';
            columns: ['set_by'];
            isOneToOne: false;
            referencedRelation: 'members';
            referencedColumns: ['id'];
          },
        ];
      };
      branch_week_hours: {
        Row: {
          branch_id: string;
          business_id: string;
          hours: NonNullable<Json>;
          weekday: number;
        };
        Insert: {
          branch_id: string;
          business_id: string;
          hours: NonNullable<Json>;
          weekday: number;
        };
        Update: {
          branch_id?: string;
          business_id?: string;
          hours?: NonNullable<Json>;
          weekday?: number;
        };
        Relationships: [
          {
            foreignKeyName: 'branch_week_hours_branch_id_fkey';
            columns: ['branch_id'];
            isOneToOne: false;
            referencedRelation: 'branches';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'branch_week_hours_business_id_fkey';
            columns: ['business_id'];
            isOneToOne: false;
            referencedRelation: 'businesses';
            referencedColumns: ['id'];
          },
        ];
      };
      branches: {
        Row: {
          address: string | null;
          booking_slug: string | null;
          business_id: string;
          cover_path: string | null;
          created_at: string;
          einvoice_turnover: boolean;
          google_review_on: boolean;
          google_review_since: string | null;
          google_review_url: string | null;
          id: string;
          instagram: string | null;
          invoice_prefix: string | null;
          lat: number | null;
          legal_name: string | null;
          licence_label: string | null;
          licence_number: string | null;
          lng: number | null;
          logo_path: string | null;
          logo_source_path: string | null;
          logo_square_path: string | null;
          mode: Database['public']['Enums']['salon_mode'];
          name: string;
          opening_hours: NonNullable<Json>;
          phone: string | null;
          receipt_language: string;
          receipt_language_2: string | null;
          settings: NonNullable<Json>;
          tax_id_2: string | null;
          tax_id_label: string;
          tax_inclusive: boolean;
          tax_name: string;
          tax_rate_bps: number;
          tax_region: string | null;
          tax2_name: string | null;
          tax2_rate_bps: number;
          trade_name: string | null;
          trn: string | null;
          us_combined_rate: number | null;
          us_services_taxed: boolean;
          vat_mode: Database['public']['Enums']['vat_mode'];
        };
        Insert: {
          address?: string | null;
          booking_slug?: string | null;
          business_id: string;
          cover_path?: string | null;
          created_at?: string;
          einvoice_turnover?: boolean;
          google_review_on?: boolean;
          google_review_since?: string | null;
          google_review_url?: string | null;
          id?: string;
          instagram?: string | null;
          invoice_prefix?: string | null;
          lat?: number | null;
          legal_name?: string | null;
          licence_label?: string | null;
          licence_number?: string | null;
          lng?: number | null;
          logo_path?: string | null;
          logo_source_path?: string | null;
          logo_square_path?: string | null;
          mode: Database['public']['Enums']['salon_mode'];
          name: string;
          opening_hours?: NonNullable<Json>;
          phone?: string | null;
          receipt_language?: string;
          receipt_language_2?: string | null;
          settings?: NonNullable<Json>;
          tax_id_2?: string | null;
          tax_id_label?: string;
          tax_inclusive?: boolean;
          tax_name?: string;
          tax_rate_bps?: number;
          tax_region?: string | null;
          tax2_name?: string | null;
          tax2_rate_bps?: number;
          trade_name?: string | null;
          trn?: string | null;
          us_combined_rate?: number | null;
          us_services_taxed?: boolean;
          vat_mode?: Database['public']['Enums']['vat_mode'];
        };
        Update: {
          address?: string | null;
          booking_slug?: string | null;
          business_id?: string;
          cover_path?: string | null;
          created_at?: string;
          einvoice_turnover?: boolean;
          google_review_on?: boolean;
          google_review_since?: string | null;
          google_review_url?: string | null;
          id?: string;
          instagram?: string | null;
          invoice_prefix?: string | null;
          lat?: number | null;
          legal_name?: string | null;
          licence_label?: string | null;
          licence_number?: string | null;
          lng?: number | null;
          logo_path?: string | null;
          logo_source_path?: string | null;
          logo_square_path?: string | null;
          mode?: Database['public']['Enums']['salon_mode'];
          name?: string;
          opening_hours?: NonNullable<Json>;
          phone?: string | null;
          receipt_language?: string;
          receipt_language_2?: string | null;
          settings?: NonNullable<Json>;
          tax_id_2?: string | null;
          tax_id_label?: string;
          tax_inclusive?: boolean;
          tax_name?: string;
          tax_rate_bps?: number;
          tax_region?: string | null;
          tax2_name?: string | null;
          tax2_rate_bps?: number;
          trade_name?: string | null;
          trn?: string | null;
          us_combined_rate?: number | null;
          us_services_taxed?: boolean;
          vat_mode?: Database['public']['Enums']['vat_mode'];
        };
        Relationships: [
          {
            foreignKeyName: 'branches_business_id_fkey';
            columns: ['business_id'];
            isOneToOne: false;
            referencedRelation: 'businesses';
            referencedColumns: ['id'];
          },
        ];
      };
      businesses: {
        Row: {
          close_note: string | null;
          closed_at: string | null;
          closed_by: string | null;
          code: string;
          code_changed_at: string | null;
          country_code: string;
          created_at: string;
          created_by: string | null;
          currency: string;
          gift_card_months: number | null;
          id: string;
          is_demo: boolean;
          leave_year_from: string;
          name: string;
          services_checked_at: string | null;
          timezone: string;
        };
        Insert: {
          close_note?: string | null;
          closed_at?: string | null;
          closed_by?: string | null;
          code: string;
          code_changed_at?: string | null;
          country_code?: string;
          created_at?: string;
          created_by?: string | null;
          currency?: string;
          gift_card_months?: number | null;
          id?: string;
          is_demo?: boolean;
          leave_year_from?: string;
          name: string;
          services_checked_at?: string | null;
          timezone?: string;
        };
        Update: {
          close_note?: string | null;
          closed_at?: string | null;
          closed_by?: string | null;
          code?: string;
          code_changed_at?: string | null;
          country_code?: string;
          created_at?: string;
          created_by?: string | null;
          currency?: string;
          gift_card_months?: number | null;
          id?: string;
          is_demo?: boolean;
          leave_year_from?: string;
          name?: string;
          services_checked_at?: string | null;
          timezone?: string;
        };
        Relationships: [];
      };
      card_payments: {
        Row: {
          amount_minor: number;
          business_id: string | null;
          charged_currency: string | null;
          charged_minor: number | null;
          checkout_id: string | null;
          created_at: string;
          created_by: string | null;
          credit_minor: number;
          currency: string;
          customer_country: string | null;
          customer_email: string | null;
          deleted_salon: string | null;
          extra_people: number;
          id: string;
          mode: string;
          months: number;
          note: string | null;
          order_id: string | null;
          paid_at: string | null;
          paid_currency: string | null;
          paid_minor: number | null;
          paid_until: string | null;
          people: number;
          plan: string | null;
          price_list: string | null;
          price_minor: number | null;
          refunded_at: string | null;
          status: string;
          tax_minor: number | null;
          transaction_id: string | null;
          card_payment_event: string | null;
        };
        Insert: {
          amount_minor: number;
          business_id?: string | null;
          charged_currency?: string | null;
          charged_minor?: number | null;
          checkout_id?: string | null;
          created_at?: string;
          created_by?: string | null;
          credit_minor?: number;
          currency?: string;
          customer_country?: string | null;
          customer_email?: string | null;
          deleted_salon?: string | null;
          extra_people?: number;
          id?: string;
          mode: string;
          months: number;
          note?: string | null;
          order_id?: string | null;
          paid_at?: string | null;
          paid_currency?: string | null;
          paid_minor?: number | null;
          paid_until?: string | null;
          people?: number;
          plan?: string | null;
          price_list?: string | null;
          price_minor?: number | null;
          refunded_at?: string | null;
          status?: string;
          tax_minor?: number | null;
          transaction_id?: string | null;
        };
        Update: {
          amount_minor?: number;
          business_id?: string | null;
          charged_currency?: string | null;
          charged_minor?: number | null;
          checkout_id?: string | null;
          created_at?: string;
          created_by?: string | null;
          credit_minor?: number;
          currency?: string;
          customer_country?: string | null;
          customer_email?: string | null;
          deleted_salon?: string | null;
          extra_people?: number;
          id?: string;
          mode?: string;
          months?: number;
          note?: string | null;
          order_id?: string | null;
          paid_at?: string | null;
          paid_currency?: string | null;
          paid_minor?: number | null;
          paid_until?: string | null;
          people?: number;
          plan?: string | null;
          price_list?: string | null;
          price_minor?: number | null;
          refunded_at?: string | null;
          status?: string;
          tax_minor?: number | null;
          transaction_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'card_payments_business_id_fkey';
            columns: ['business_id'];
            isOneToOne: false;
            referencedRelation: 'businesses';
            referencedColumns: ['id'];
          },
        ];
      };
      cash_closings: {
        Row: {
          approved_at: string | null;
          approved_by: string | null;
          bank_ref: string | null;
          banked_by: string | null;
          banked_on: string | null;
          branch_id: string;
          business_date: string;
          business_id: string;
          counted_by: string | null;
          counted_cash_minor: number | null;
          created_at: string;
          created_by: string | null;
          denominations: NonNullable<Json>;
          drawer_closed_confirmed: boolean;
          expected_cash_minor: number | null;
          first_count_minor: number | null;
          id: string;
          needs_owner: boolean;
          opening_cash_minor: number | null;
          reason: string | null;
          returned_reason: string | null;
          status: string;
          submitted_at: string | null;
          submitted_by: string | null;
          taken_out_minor: number;
          taken_out_to: string | null;
          updated_at: string;
          variance_minor: number | null;
        };
        Insert: {
          approved_at?: string | null;
          approved_by?: string | null;
          bank_ref?: string | null;
          banked_by?: string | null;
          banked_on?: string | null;
          branch_id: string;
          business_date: string;
          business_id: string;
          counted_by?: string | null;
          counted_cash_minor?: number | null;
          created_at?: string;
          created_by?: string | null;
          denominations?: NonNullable<Json>;
          drawer_closed_confirmed?: boolean;
          expected_cash_minor?: number | null;
          first_count_minor?: number | null;
          id?: string;
          needs_owner?: boolean;
          opening_cash_minor?: number | null;
          reason?: string | null;
          returned_reason?: string | null;
          status?: string;
          submitted_at?: string | null;
          submitted_by?: string | null;
          taken_out_minor?: number;
          taken_out_to?: string | null;
          updated_at?: string;
          variance_minor?: number | null;
        };
        Update: {
          approved_at?: string | null;
          approved_by?: string | null;
          bank_ref?: string | null;
          banked_by?: string | null;
          banked_on?: string | null;
          branch_id?: string;
          business_date?: string;
          business_id?: string;
          counted_by?: string | null;
          counted_cash_minor?: number | null;
          created_at?: string;
          created_by?: string | null;
          denominations?: NonNullable<Json>;
          drawer_closed_confirmed?: boolean;
          expected_cash_minor?: number | null;
          first_count_minor?: number | null;
          id?: string;
          needs_owner?: boolean;
          opening_cash_minor?: number | null;
          reason?: string | null;
          returned_reason?: string | null;
          status?: string;
          submitted_at?: string | null;
          submitted_by?: string | null;
          taken_out_minor?: number;
          taken_out_to?: string | null;
          updated_at?: string;
          variance_minor?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: 'cash_closings_approved_by_fkey';
            columns: ['approved_by'];
            isOneToOne: false;
            referencedRelation: 'members';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'cash_closings_banked_by_fkey';
            columns: ['banked_by'];
            isOneToOne: false;
            referencedRelation: 'members';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'cash_closings_branch_id_fkey';
            columns: ['branch_id'];
            isOneToOne: false;
            referencedRelation: 'branches';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'cash_closings_business_id_fkey';
            columns: ['business_id'];
            isOneToOne: false;
            referencedRelation: 'businesses';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'cash_closings_counted_by_fkey';
            columns: ['counted_by'];
            isOneToOne: false;
            referencedRelation: 'members';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'cash_closings_created_by_fkey';
            columns: ['created_by'];
            isOneToOne: false;
            referencedRelation: 'members';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'cash_closings_submitted_by_fkey';
            columns: ['submitted_by'];
            isOneToOne: false;
            referencedRelation: 'members';
            referencedColumns: ['id'];
          },
        ];
      };
      commission_payments: {
        Row: {
          amount_minor: number;
          branch_id: string;
          business_id: string;
          created_at: string;
          created_by: string | null;
          employee_id: string;
          id: string;
          method: Database['public']['Enums']['payment_method'];
          paid_on: string;
          period: string;
          reverse_reason: string | null;
          reversed_at: string | null;
          reversed_by: string | null;
          status: string;
        };
        Insert: {
          amount_minor: number;
          branch_id: string;
          business_id: string;
          created_at?: string;
          created_by?: string | null;
          employee_id: string;
          id?: string;
          method: Database['public']['Enums']['payment_method'];
          paid_on: string;
          period: string;
          reverse_reason?: string | null;
          reversed_at?: string | null;
          reversed_by?: string | null;
          status?: string;
        };
        Update: {
          amount_minor?: number;
          branch_id?: string;
          business_id?: string;
          created_at?: string;
          created_by?: string | null;
          employee_id?: string;
          id?: string;
          method?: Database['public']['Enums']['payment_method'];
          paid_on?: string;
          period?: string;
          reverse_reason?: string | null;
          reversed_at?: string | null;
          reversed_by?: string | null;
          status?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'commission_payments_branch_id_fkey';
            columns: ['branch_id'];
            isOneToOne: false;
            referencedRelation: 'branches';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'commission_payments_business_id_fkey';
            columns: ['business_id'];
            isOneToOne: false;
            referencedRelation: 'businesses';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'commission_payments_created_by_fkey';
            columns: ['created_by'];
            isOneToOne: false;
            referencedRelation: 'members';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'commission_payments_employee_id_fkey';
            columns: ['employee_id'];
            isOneToOne: false;
            referencedRelation: 'employees';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'commission_payments_reversed_by_fkey';
            columns: ['reversed_by'];
            isOneToOne: false;
            referencedRelation: 'members';
            referencedColumns: ['id'];
          },
        ];
      };
      compliance_documents: {
        Row: {
          active: boolean;
          branch_id: string | null;
          business_id: string;
          created_at: string;
          created_by: string | null;
          doc_type: string;
          employee_id: string | null;
          evidence_path: string | null;
          expires_on: string | null;
          holder_type: string;
          id: string;
          issued_on: string | null;
          local_name: string | null;
          number: string | null;
          previous_id: string | null;
          reminder_days: number;
          remove_reason: string | null;
          removed_at: string | null;
          removed_by: string | null;
          renewal_cost_minor: number | null;
          version: number;
        };
        Insert: {
          active?: boolean;
          branch_id?: string | null;
          business_id: string;
          created_at?: string;
          created_by?: string | null;
          doc_type: string;
          employee_id?: string | null;
          evidence_path?: string | null;
          expires_on?: string | null;
          holder_type: string;
          id?: string;
          issued_on?: string | null;
          local_name?: string | null;
          number?: string | null;
          previous_id?: string | null;
          reminder_days?: number;
          remove_reason?: string | null;
          removed_at?: string | null;
          removed_by?: string | null;
          renewal_cost_minor?: number | null;
          version?: number;
        };
        Update: {
          active?: boolean;
          branch_id?: string | null;
          business_id?: string;
          created_at?: string;
          created_by?: string | null;
          doc_type?: string;
          employee_id?: string | null;
          evidence_path?: string | null;
          expires_on?: string | null;
          holder_type?: string;
          id?: string;
          issued_on?: string | null;
          local_name?: string | null;
          number?: string | null;
          previous_id?: string | null;
          reminder_days?: number;
          remove_reason?: string | null;
          removed_at?: string | null;
          removed_by?: string | null;
          renewal_cost_minor?: number | null;
          version?: number;
        };
        Relationships: [
          {
            foreignKeyName: 'compliance_documents_branch_id_fkey';
            columns: ['branch_id'];
            isOneToOne: false;
            referencedRelation: 'branches';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'compliance_documents_business_id_fkey';
            columns: ['business_id'];
            isOneToOne: false;
            referencedRelation: 'businesses';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'compliance_documents_created_by_fkey';
            columns: ['created_by'];
            isOneToOne: false;
            referencedRelation: 'members';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'compliance_documents_employee_id_fkey';
            columns: ['employee_id'];
            isOneToOne: false;
            referencedRelation: 'employees';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'compliance_documents_previous_id_fkey';
            columns: ['previous_id'];
            isOneToOne: false;
            referencedRelation: 'compliance_documents';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'compliance_documents_removed_by_fkey';
            columns: ['removed_by'];
            isOneToOne: false;
            referencedRelation: 'members';
            referencedColumns: ['id'];
          },
        ];
      };
      compliance_removals: {
        Row: {
          branch_id: string | null;
          business_id: string;
          created_at: string;
          doc_type: string;
          document_id: string | null;
          employee_id: string | null;
          holder_type: string;
          id: string;
          reason: string | null;
          removed_by: string | null;
        };
        Insert: {
          branch_id?: string | null;
          business_id: string;
          created_at?: string;
          doc_type: string;
          document_id?: string | null;
          employee_id?: string | null;
          holder_type: string;
          id?: string;
          reason?: string | null;
          removed_by?: string | null;
        };
        Update: {
          branch_id?: string | null;
          business_id?: string;
          created_at?: string;
          doc_type?: string;
          document_id?: string | null;
          employee_id?: string | null;
          holder_type?: string;
          id?: string;
          reason?: string | null;
          removed_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'compliance_removals_branch_id_fkey';
            columns: ['branch_id'];
            isOneToOne: false;
            referencedRelation: 'branches';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'compliance_removals_business_id_fkey';
            columns: ['business_id'];
            isOneToOne: false;
            referencedRelation: 'businesses';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'compliance_removals_document_id_fkey';
            columns: ['document_id'];
            isOneToOne: false;
            referencedRelation: 'compliance_documents';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'compliance_removals_employee_id_fkey';
            columns: ['employee_id'];
            isOneToOne: false;
            referencedRelation: 'employees';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'compliance_removals_removed_by_fkey';
            columns: ['removed_by'];
            isOneToOne: false;
            referencedRelation: 'members';
            referencedColumns: ['id'];
          },
        ];
      };
      consents: {
        Row: {
          created_at: string;
          granted: boolean;
          id: string;
          kind: string;
          privacy_page: string | null;
          terms_page: string | null;
          source: string;
          user_id: string;
          version: string | null;
        };
        Insert: {
          created_at?: string;
          granted: boolean;
          id?: string;
          kind: string;
          privacy_page?: string | null;
          terms_page?: string | null;
          source: string;
          user_id: string;
          version?: string | null;
        };
        Update: {
          created_at?: string;
          granted?: boolean;
          id?: string;
          kind?: string;
          privacy_page?: string | null;
          terms_page?: string | null;
          source?: string;
          user_id?: string;
          version?: string | null;
        };
        Relationships: [];
      };
      customer_addresses: {
        Row: {
          business_id: string;
          country_code: string;
          created_at: string;
          customer_id: string;
          id: string;
          label: string;
          lat: number | null;
          lines: NonNullable<Json>;
          lng: number | null;
          note: string | null;
          removed_at: string | null;
        };
        Insert: {
          business_id: string;
          country_code: string;
          created_at?: string;
          customer_id: string;
          id?: string;
          label?: string;
          lat?: number | null;
          lines: NonNullable<Json>;
          lng?: number | null;
          note?: string | null;
          removed_at?: string | null;
        };
        Update: {
          business_id?: string;
          country_code?: string;
          created_at?: string;
          customer_id?: string;
          id?: string;
          label?: string;
          lat?: number | null;
          lines?: NonNullable<Json>;
          lng?: number | null;
          note?: string | null;
          removed_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'customer_addresses_business_id_fkey';
            columns: ['business_id'];
            isOneToOne: false;
            referencedRelation: 'businesses';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'customer_addresses_customer_id_fkey';
            columns: ['customer_id'];
            isOneToOne: false;
            referencedRelation: 'customers';
            referencedColumns: ['id'];
          },
        ];
      };
      customer_cards: {
        Row: {
          business_id: string;
          created_at: string;
          created_by: string | null;
          customer_id: string;
          id: string;
          replaced_at: string | null;
          token: string;
        };
        Insert: {
          business_id: string;
          created_at?: string;
          created_by?: string | null;
          customer_id: string;
          id?: string;
          replaced_at?: string | null;
          token?: string;
        };
        Update: {
          business_id?: string;
          created_at?: string;
          created_by?: string | null;
          customer_id?: string;
          id?: string;
          replaced_at?: string | null;
          token?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'customer_cards_business_id_fkey';
            columns: ['business_id'];
            isOneToOne: false;
            referencedRelation: 'businesses';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'customer_cards_created_by_fkey';
            columns: ['created_by'];
            isOneToOne: false;
            referencedRelation: 'members';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'customer_cards_customer_id_fkey';
            columns: ['customer_id'];
            isOneToOne: false;
            referencedRelation: 'customers';
            referencedColumns: ['id'];
          },
        ];
      };
      customer_counters: {
        Row: {
          business_id: string;
          next_number: number;
        };
        Insert: {
          business_id: string;
          next_number: number;
        };
        Update: {
          business_id?: string;
          next_number?: number;
        };
        Relationships: [
          {
            foreignKeyName: 'customer_counters_business_id_fkey';
            columns: ['business_id'];
            isOneToOne: true;
            referencedRelation: 'businesses';
            referencedColumns: ['id'];
          },
        ];
      };
      customer_memberships: {
        Row: {
          all_branches: boolean;
          all_services: boolean;
          anchor_day: number;
          at_home: boolean;
          benefit: string;
          branch_id: string;
          branch_ids: string[];
          business_id: string;
          cancelled_on: string | null;
          carry_over: boolean;
          created_at: string;
          created_by: string | null;
          customer_id: string;
          daily_limit: number | null;
          grace_days: number;
          id: string;
          joining_fee_minor: number | null;
          max_pause_days: number | null;
          membership_id: string | null;
          min_months: number | null;
          monthly_price_minor: number;
          name: string;
          notes: string | null;
          paid_until: string;
          percent_bps: number | null;
          service_ids: string[];
          starts_on: string;
          status: string;
          terms: string | null;
          value_per_visit_minor: number | null;
          visits_per_month: number | null;
        };
        Insert: {
          all_branches?: boolean;
          all_services?: boolean;
          anchor_day: number;
          at_home?: boolean;
          benefit: string;
          branch_id: string;
          branch_ids?: string[];
          business_id: string;
          cancelled_on?: string | null;
          carry_over?: boolean;
          created_at?: string;
          created_by?: string | null;
          customer_id: string;
          daily_limit?: number | null;
          grace_days?: number;
          id?: string;
          joining_fee_minor?: number | null;
          max_pause_days?: number | null;
          membership_id?: string | null;
          min_months?: number | null;
          monthly_price_minor: number;
          name: string;
          notes?: string | null;
          paid_until: string;
          percent_bps?: number | null;
          service_ids?: string[];
          starts_on: string;
          status?: string;
          terms?: string | null;
          value_per_visit_minor?: number | null;
          visits_per_month?: number | null;
        };
        Update: {
          all_branches?: boolean;
          all_services?: boolean;
          anchor_day?: number;
          at_home?: boolean;
          benefit?: string;
          branch_id?: string;
          branch_ids?: string[];
          business_id?: string;
          cancelled_on?: string | null;
          carry_over?: boolean;
          created_at?: string;
          created_by?: string | null;
          customer_id?: string;
          daily_limit?: number | null;
          grace_days?: number;
          id?: string;
          joining_fee_minor?: number | null;
          max_pause_days?: number | null;
          membership_id?: string | null;
          min_months?: number | null;
          monthly_price_minor?: number;
          name?: string;
          notes?: string | null;
          paid_until?: string;
          percent_bps?: number | null;
          service_ids?: string[];
          starts_on?: string;
          status?: string;
          terms?: string | null;
          value_per_visit_minor?: number | null;
          visits_per_month?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: 'customer_memberships_branch_id_fkey';
            columns: ['branch_id'];
            isOneToOne: false;
            referencedRelation: 'branches';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'customer_memberships_business_id_fkey';
            columns: ['business_id'];
            isOneToOne: false;
            referencedRelation: 'businesses';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'customer_memberships_created_by_fkey';
            columns: ['created_by'];
            isOneToOne: false;
            referencedRelation: 'members';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'customer_memberships_customer_id_fkey';
            columns: ['customer_id'];
            isOneToOne: false;
            referencedRelation: 'customers';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'customer_memberships_membership_id_fkey';
            columns: ['membership_id'];
            isOneToOne: false;
            referencedRelation: 'memberships';
            referencedColumns: ['id'];
          },
        ];
      };
      customer_flags: {
        Row: {
          business_id: string;
          customer_id: string;
          id: string;
          kind: string;
          reason: string;
          set_at: string;
          set_by: string | null;
        };
        Insert: {
          business_id: string;
          customer_id: string;
          id?: string;
          kind: string;
          reason: string;
          set_at?: string;
          set_by?: string | null;
        };
        Update: {
          business_id?: string;
          customer_id?: string;
          id?: string;
          kind?: string;
          reason?: string;
          set_at?: string;
          set_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'customer_flags_business_id_fkey';
            columns: ['business_id'];
            isOneToOne: false;
            referencedRelation: 'businesses';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'customer_flags_customer_id_fkey';
            columns: ['customer_id'];
            isOneToOne: false;
            referencedRelation: 'customers';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'customer_flags_set_by_fkey';
            columns: ['set_by'];
            isOneToOne: false;
            referencedRelation: 'members';
            referencedColumns: ['id'];
          },
        ];
      };
      customer_notes: {
        Row: {
          author_id: string | null;
          author_name: string;
          business_id: string;
          created_at: string;
          customer_id: string;
          id: string;
          note: string;
        };
        Insert: {
          author_id?: string | null;
          author_name: string;
          business_id: string;
          created_at?: string;
          customer_id: string;
          id?: string;
          note: string;
        };
        Update: {
          author_id?: string | null;
          author_name?: string;
          business_id?: string;
          created_at?: string;
          customer_id?: string;
          id?: string;
          note?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'customer_notes_author_id_fkey';
            columns: ['author_id'];
            isOneToOne: false;
            referencedRelation: 'members';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'customer_notes_business_id_fkey';
            columns: ['business_id'];
            isOneToOne: false;
            referencedRelation: 'businesses';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'customer_notes_customer_id_fkey';
            columns: ['customer_id'];
            isOneToOne: false;
            referencedRelation: 'customers';
            referencedColumns: ['id'];
          },
        ];
      };
      customer_package_items: {
        Row: {
          customer_package_id: string;
          expired: number;
          id: string;
          name: string;
          refunded: number;
          service_id: string;
          sessions: number;
          sizes: string[] | null;
          tax_codes: Json | null;
          tax_minor: number;
          used: number;
          used_value_minor: number;
          value_minor: number;
        };
        Insert: {
          customer_package_id: string;
          expired?: number;
          id?: string;
          name: string;
          refunded?: number;
          service_id: string;
          sessions: number;
          sizes?: string[] | null;
          tax_codes?: Json | null;
          tax_minor?: number;
          used?: number;
          used_value_minor?: number;
          value_minor: number;
        };
        Update: {
          customer_package_id?: string;
          expired?: number;
          id?: string;
          name?: string;
          refunded?: number;
          service_id?: string;
          sessions?: number;
          sizes?: string[] | null;
          tax_codes?: Json | null;
          tax_minor?: number;
          used?: number;
          used_value_minor?: number;
          value_minor?: number;
        };
        Relationships: [
          {
            foreignKeyName: 'customer_package_items_customer_package_id_fkey';
            columns: ['customer_package_id'];
            isOneToOne: false;
            referencedRelation: 'customer_packages';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'customer_package_items_service_id_fkey';
            columns: ['service_id'];
            isOneToOne: false;
            referencedRelation: 'services';
            referencedColumns: ['id'];
          },
        ];
      };
      customer_package_users: {
        Row: {
          customer_id: string;
          customer_package_id: string;
          id: string;
        };
        Insert: {
          customer_id: string;
          customer_package_id: string;
          id?: string;
        };
        Update: {
          customer_id?: string;
          customer_package_id?: string;
          id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'customer_package_users_customer_id_fkey';
            columns: ['customer_id'];
            isOneToOne: false;
            referencedRelation: 'customers';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'customer_package_users_customer_package_id_fkey';
            columns: ['customer_package_id'];
            isOneToOne: false;
            referencedRelation: 'customer_packages';
            referencedColumns: ['id'];
          },
        ];
      };
      customer_packages: {
        Row: {
          all_branches: boolean;
          at_home: boolean;
          branch_id: string;
          branch_ids: string[];
          business_id: string;
          created_at: string;
          created_by: string | null;
          customer_id: string;
          ended_on: string | null;
          id: string;
          import_id: string | null;
          name: string;
          package_id: string | null;
          paid_minor: number;
          sale_id: string | null;
          shareable: boolean;
          starts_on: string;
          status: string;
          tax_minor: number;
          terms: string | null;
          valid_until: string | null;
          value_minor: number;
        };
        Insert: {
          all_branches?: boolean;
          at_home?: boolean;
          branch_id: string;
          branch_ids?: string[];
          business_id: string;
          created_at?: string;
          created_by?: string | null;
          customer_id: string;
          ended_on?: string | null;
          id?: string;
          import_id?: string | null;
          name: string;
          package_id?: string | null;
          paid_minor: number;
          sale_id?: string | null;
          shareable?: boolean;
          starts_on: string;
          status?: string;
          tax_minor?: number;
          terms?: string | null;
          valid_until?: string | null;
          value_minor: number;
        };
        Update: {
          all_branches?: boolean;
          at_home?: boolean;
          branch_id?: string;
          branch_ids?: string[];
          business_id?: string;
          created_at?: string;
          created_by?: string | null;
          customer_id?: string;
          ended_on?: string | null;
          id?: string;
          import_id?: string | null;
          name?: string;
          package_id?: string | null;
          paid_minor?: number;
          sale_id?: string | null;
          shareable?: boolean;
          starts_on?: string;
          status?: string;
          tax_minor?: number;
          terms?: string | null;
          valid_until?: string | null;
          value_minor?: number;
        };
        Relationships: [
          {
            foreignKeyName: 'customer_packages_branch_id_fkey';
            columns: ['branch_id'];
            isOneToOne: false;
            referencedRelation: 'branches';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'customer_packages_business_id_fkey';
            columns: ['business_id'];
            isOneToOne: false;
            referencedRelation: 'businesses';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'customer_packages_created_by_fkey';
            columns: ['created_by'];
            isOneToOne: false;
            referencedRelation: 'members';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'customer_packages_customer_id_fkey';
            columns: ['customer_id'];
            isOneToOne: false;
            referencedRelation: 'customers';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'customer_packages_import_id_fkey';
            columns: ['import_id'];
            isOneToOne: false;
            referencedRelation: 'imports';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'customer_packages_package_id_fkey';
            columns: ['package_id'];
            isOneToOne: false;
            referencedRelation: 'packages';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'customer_packages_sale_id_fkey';
            columns: ['sale_id'];
            isOneToOne: false;
            referencedRelation: 'sales';
            referencedColumns: ['id'];
          },
        ];
      };
      customers: {
        Row: {
          allergies: string | null;
          avoid_products: string | null;
          birthday: string | null;
          business_id: string;
          created_at: string;
          created_by: string | null;
          deleted_at: string | null;
          deleted_by: string | null;
          email: string | null;
          erased_at: string | null;
          id: string;
          language: string | null;
          last_purchase_at: string | null;
          last_visit_at: string | null;
          marketing_opt_in: boolean;
          merged_into: string | null;
          name: string;
          no_reminders: boolean;
          no_show_count: number;
          notes: string | null;
          number: number;
          offers_stopped_on: string | null;
          offers_yes_by: string | null;
          offers_yes_on: string | null;
          phone: string | null;
          phone_digits: string | null;
          preferences: string | null;
          preferred_employee_id: string | null;
          risk_flags: string[];
          tags: string[];
          visit_count: number;
        };
        Insert: {
          allergies?: string | null;
          avoid_products?: string | null;
          birthday?: string | null;
          business_id: string;
          created_at?: string;
          created_by?: string | null;
          deleted_at?: string | null;
          deleted_by?: string | null;
          email?: string | null;
          erased_at?: string | null;
          id?: string;
          language?: string | null;
          last_purchase_at?: string | null;
          last_visit_at?: string | null;
          marketing_opt_in?: boolean;
          merged_into?: string | null;
          name: string;
          no_reminders?: boolean;
          no_show_count?: number;
          notes?: string | null;
          number?: number;
          offers_stopped_on?: string | null;
          offers_yes_by?: string | null;
          offers_yes_on?: string | null;
          phone?: string | null;
          phone_digits?: never;
          preferences?: string | null;
          preferred_employee_id?: string | null;
          risk_flags?: string[];
          tags?: string[];
          visit_count?: number;
        };
        Update: {
          allergies?: string | null;
          avoid_products?: string | null;
          birthday?: string | null;
          business_id?: string;
          created_at?: string;
          created_by?: string | null;
          deleted_at?: string | null;
          deleted_by?: string | null;
          email?: string | null;
          erased_at?: string | null;
          id?: string;
          language?: string | null;
          last_purchase_at?: string | null;
          last_visit_at?: string | null;
          marketing_opt_in?: boolean;
          merged_into?: string | null;
          name?: string;
          no_reminders?: boolean;
          no_show_count?: number;
          notes?: string | null;
          number?: number;
          offers_stopped_on?: string | null;
          offers_yes_by?: string | null;
          offers_yes_on?: string | null;
          phone?: string | null;
          phone_digits?: never;
          preferences?: string | null;
          preferred_employee_id?: string | null;
          risk_flags?: string[];
          tags?: string[];
          visit_count?: number;
        };
        Relationships: [
          {
            foreignKeyName: 'customers_business_id_fkey';
            columns: ['business_id'];
            isOneToOne: false;
            referencedRelation: 'businesses';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'customers_created_by_fkey';
            columns: ['created_by'];
            isOneToOne: false;
            referencedRelation: 'members';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'customers_deleted_by_fkey';
            columns: ['deleted_by'];
            isOneToOne: false;
            referencedRelation: 'members';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'customers_merged_into_fkey';
            columns: ['merged_into'];
            isOneToOne: false;
            referencedRelation: 'customers';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'customers_preferred_employee_id_fkey';
            columns: ['preferred_employee_id'];
            isOneToOne: false;
            referencedRelation: 'employees';
            referencedColumns: ['id'];
          },
        ];
      };
      deliveries: {
        Row: {
          bill_id: string | null;
          branch_id: string;
          business_date: string;
          business_id: string;
          cancel_reason: string | null;
          cancelled_by: string | null;
          client_ref: string | null;
          id: string;
          note: string | null;
          note_path: string | null;
          number: number;
          priced_at: string | null;
          priced_by: string | null;
          received_at: string;
          received_by: string | null;
          received_name: string;
          status: string;
          supplier_id: string | null;
          supplier_name: string | null;
        };
        Insert: {
          bill_id?: string | null;
          branch_id: string;
          business_date: string;
          business_id: string;
          cancel_reason?: string | null;
          cancelled_by?: string | null;
          client_ref?: string | null;
          id?: string;
          note?: string | null;
          note_path?: string | null;
          number: number;
          priced_at?: string | null;
          priced_by?: string | null;
          received_at?: string;
          received_by?: string | null;
          received_name: string;
          status?: string;
          supplier_id?: string | null;
          supplier_name?: string | null;
        };
        Update: {
          bill_id?: string | null;
          branch_id?: string;
          business_date?: string;
          business_id?: string;
          cancel_reason?: string | null;
          cancelled_by?: string | null;
          client_ref?: string | null;
          id?: string;
          note?: string | null;
          note_path?: string | null;
          number?: number;
          priced_at?: string | null;
          priced_by?: string | null;
          received_at?: string;
          received_by?: string | null;
          received_name?: string;
          status?: string;
          supplier_id?: string | null;
          supplier_name?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'deliveries_bill_id_fkey';
            columns: ['bill_id'];
            isOneToOne: false;
            referencedRelation: 'purchase_bills';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'deliveries_branch_id_fkey';
            columns: ['branch_id'];
            isOneToOne: false;
            referencedRelation: 'branches';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'deliveries_business_id_fkey';
            columns: ['business_id'];
            isOneToOne: false;
            referencedRelation: 'businesses';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'deliveries_cancelled_by_fkey';
            columns: ['cancelled_by'];
            isOneToOne: false;
            referencedRelation: 'members';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'deliveries_priced_by_fkey';
            columns: ['priced_by'];
            isOneToOne: false;
            referencedRelation: 'members';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'deliveries_received_by_fkey';
            columns: ['received_by'];
            isOneToOne: false;
            referencedRelation: 'members';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'deliveries_supplier_id_fkey';
            columns: ['supplier_id'];
            isOneToOne: false;
            referencedRelation: 'suppliers';
            referencedColumns: ['id'];
          },
        ];
      };
      delivery_lines: {
        Row: {
          business_id: string;
          delivery_id: string;
          id: string;
          item_id: string;
          pack_size: number | null;
          packs: number;
          sort: number;
        };
        Insert: {
          business_id: string;
          delivery_id: string;
          id?: string;
          item_id: string;
          pack_size?: number | null;
          packs: number;
          sort?: number;
        };
        Update: {
          business_id?: string;
          delivery_id?: string;
          id?: string;
          item_id?: string;
          pack_size?: number | null;
          packs?: number;
          sort?: number;
        };
        Relationships: [
          {
            foreignKeyName: 'delivery_lines_business_id_fkey';
            columns: ['business_id'];
            isOneToOne: false;
            referencedRelation: 'businesses';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'delivery_lines_delivery_id_fkey';
            columns: ['delivery_id'];
            isOneToOne: false;
            referencedRelation: 'deliveries';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'delivery_lines_item_id_fkey';
            columns: ['item_id'];
            isOneToOne: false;
            referencedRelation: 'inventory_items';
            referencedColumns: ['id'];
          },
        ];
      };
      email_confirmations: {
        Row: {
          confirmed_at: string;
          email: string;
          how: string;
          user_id: string;
        };
        Insert: {
          confirmed_at?: string;
          email: string;
          how: string;
          user_id: string;
        };
        Update: {
          confirmed_at?: string;
          email?: string;
          how?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      employees: {
        Row: {
          active: boolean;
          base_salary_minor: number;
          branch_id: string;
          business_id: string;
          colour: string | null;
          commission_bps: number;
          created_at: string;
          employee_code: string | null;
          erased_at: string | null;
          full_name: string;
          id: string;
          left_on: string | null;
          member_id: string | null;
          phone: string | null;
          role_title: string;
          started_on: string;
          wps_required: boolean;
          leave_manager: {
            active: boolean;
            business_id: string;
            created_at: string;
            default_branch_id: string | null;
            display_name: string;
            id: string;
            phone: string | null;
            role: Database['public']['Enums']['member_role'];
            user_id: string;
            username: string | null;
          } | null;
        };
        Insert: {
          active?: boolean;
          base_salary_minor?: number;
          branch_id: string;
          business_id: string;
          colour?: string | null;
          commission_bps?: number;
          created_at?: string;
          employee_code?: string | null;
          erased_at?: string | null;
          full_name: string;
          id?: string;
          left_on?: string | null;
          member_id?: string | null;
          phone?: string | null;
          role_title?: string;
          started_on: string;
          wps_required?: boolean;
        };
        Update: {
          active?: boolean;
          base_salary_minor?: number;
          branch_id?: string;
          business_id?: string;
          colour?: string | null;
          commission_bps?: number;
          created_at?: string;
          employee_code?: string | null;
          erased_at?: string | null;
          full_name?: string;
          id?: string;
          left_on?: string | null;
          member_id?: string | null;
          phone?: string | null;
          role_title?: string;
          started_on?: string;
          wps_required?: boolean;
        };
        Relationships: [
          {
            foreignKeyName: 'employees_branch_id_fkey';
            columns: ['branch_id'];
            isOneToOne: false;
            referencedRelation: 'branches';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'employees_business_id_fkey';
            columns: ['business_id'];
            isOneToOne: false;
            referencedRelation: 'businesses';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'employees_member_id_fkey';
            columns: ['member_id'];
            isOneToOne: true;
            referencedRelation: 'members';
            referencedColumns: ['id'];
          },
        ];
      };
      expense_categories: {
        Row: {
          account_id: string | null;
          archived: boolean;
          business_id: string;
          icon: string;
          id: string;
          key: string | null;
          name: string;
          sort: number;
        };
        Insert: {
          account_id?: string | null;
          archived?: boolean;
          business_id: string;
          icon?: string;
          id?: string;
          key?: string | null;
          name: string;
          sort?: number;
        };
        Update: {
          account_id?: string | null;
          archived?: boolean;
          business_id?: string;
          icon?: string;
          id?: string;
          key?: string | null;
          name?: string;
          sort?: number;
        };
        Relationships: [
          {
            foreignKeyName: 'expense_categories_account_id_fkey';
            columns: ['account_id'];
            isOneToOne: false;
            referencedRelation: 'accounts';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'expense_categories_business_id_fkey';
            columns: ['business_id'];
            isOneToOne: false;
            referencedRelation: 'businesses';
            referencedColumns: ['id'];
          },
        ];
      };
      expenses: {
        Row: {
          amount_minor: number;
          branch_id: string;
          business_date: string;
          business_id: string;
          category_id: string;
          client_ref: string | null;
          created_at: string;
          created_by: string | null;
          id: string;
          method: Database['public']['Enums']['payment_method'];
          note: string | null;
          paid_by_member_id: string | null;
          receipt_path: string | null;
          reverse_reason: string | null;
          reversed_at: string | null;
          reversed_by: string | null;
          status: string;
          vat_minor: number;
        };
        Insert: {
          amount_minor: number;
          branch_id: string;
          business_date: string;
          business_id: string;
          category_id: string;
          client_ref?: string | null;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          method: Database['public']['Enums']['payment_method'];
          note?: string | null;
          paid_by_member_id?: string | null;
          receipt_path?: string | null;
          reverse_reason?: string | null;
          reversed_at?: string | null;
          reversed_by?: string | null;
          status?: string;
          vat_minor?: number;
        };
        Update: {
          amount_minor?: number;
          branch_id?: string;
          business_date?: string;
          business_id?: string;
          category_id?: string;
          client_ref?: string | null;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          method?: Database['public']['Enums']['payment_method'];
          note?: string | null;
          paid_by_member_id?: string | null;
          receipt_path?: string | null;
          reverse_reason?: string | null;
          reversed_at?: string | null;
          reversed_by?: string | null;
          status?: string;
          vat_minor?: number;
        };
        Relationships: [
          {
            foreignKeyName: 'expenses_branch_id_fkey';
            columns: ['branch_id'];
            isOneToOne: false;
            referencedRelation: 'branches';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'expenses_business_id_fkey';
            columns: ['business_id'];
            isOneToOne: false;
            referencedRelation: 'businesses';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'expenses_category_id_fkey';
            columns: ['category_id'];
            isOneToOne: false;
            referencedRelation: 'expense_categories';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'expenses_created_by_fkey';
            columns: ['created_by'];
            isOneToOne: false;
            referencedRelation: 'members';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'expenses_paid_by_member_id_fkey';
            columns: ['paid_by_member_id'];
            isOneToOne: false;
            referencedRelation: 'members';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'expenses_reversed_by_fkey';
            columns: ['reversed_by'];
            isOneToOne: false;
            referencedRelation: 'members';
            referencedColumns: ['id'];
          },
        ];
      };
      file_deletions: {
        Row: {
          bucket: string;
          created_at: string;
          done_at: string | null;
          id: string;
          path: string;
          reason: string;
        };
        Insert: {
          bucket: string;
          created_at?: string;
          done_at?: string | null;
          id?: string;
          path: string;
          reason: string;
        };
        Update: {
          bucket?: string;
          created_at?: string;
          done_at?: string | null;
          id?: string;
          path?: string;
          reason?: string;
        };
        Relationships: [];
      };
      fx_rates: {
        Row: {
          currency: string;
          day: string;
          per_usd: number;
          source: string;
        };
        Insert: {
          currency: string;
          day: string;
          per_usd: number;
          source?: string;
        };
        Update: {
          currency?: string;
          day?: string;
          per_usd?: number;
          source?: string;
        };
        Relationships: [];
      };
      gift_card_links: {
        Row: {
          business_id: string;
          code: string;
          gift_card_id: string;
          id: string;
          replaced_at: string;
          replaced_by: string | null;
          token: string;
        };
        Insert: {
          business_id: string;
          code: string;
          gift_card_id: string;
          id?: string;
          replaced_at?: string;
          replaced_by?: string | null;
          token: string;
        };
        Update: {
          business_id?: string;
          code?: string;
          gift_card_id?: string;
          id?: string;
          replaced_at?: string;
          replaced_by?: string | null;
          token?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'gift_card_links_business_id_fkey';
            columns: ['business_id'];
            isOneToOne: false;
            referencedRelation: 'businesses';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'gift_card_links_gift_card_id_fkey';
            columns: ['gift_card_id'];
            isOneToOne: false;
            referencedRelation: 'gift_cards';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'gift_card_links_replaced_by_fkey';
            columns: ['replaced_by'];
            isOneToOne: false;
            referencedRelation: 'members';
            referencedColumns: ['id'];
          },
        ];
      };
      gift_card_uses: {
        Row: {
          amount_minor: number;
          business_id: string;
          created_at: string;
          created_by: string | null;
          gift_card_id: string;
          id: string;
          refund_id: string | null;
          sale_id: string | null;
        };
        Insert: {
          amount_minor: number;
          business_id: string;
          created_at?: string;
          created_by?: string | null;
          gift_card_id: string;
          id?: string;
          refund_id?: string | null;
          sale_id?: string | null;
        };
        Update: {
          amount_minor?: number;
          business_id?: string;
          created_at?: string;
          created_by?: string | null;
          gift_card_id?: string;
          id?: string;
          refund_id?: string | null;
          sale_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'gift_card_uses_business_id_fkey';
            columns: ['business_id'];
            isOneToOne: false;
            referencedRelation: 'businesses';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'gift_card_uses_created_by_fkey';
            columns: ['created_by'];
            isOneToOne: false;
            referencedRelation: 'members';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'gift_card_uses_gift_card_id_fkey';
            columns: ['gift_card_id'];
            isOneToOne: false;
            referencedRelation: 'gift_cards';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'gift_card_uses_refund_id_fkey';
            columns: ['refund_id'];
            isOneToOne: false;
            referencedRelation: 'refunds';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'gift_card_uses_sale_id_fkey';
            columns: ['sale_id'];
            isOneToOne: false;
            referencedRelation: 'sales';
            referencedColumns: ['id'];
          },
        ];
      };
      gift_cards: {
        Row: {
          balance_minor: number;
          branch_id: string;
          business_id: string;
          code: string;
          created_at: string;
          created_by: string | null;
          customer_id: string | null;
          expires_on: string | null;
          from_name: string | null;
          id: string;
          import_id: string | null;
          initial_minor: number;
          message: string | null;
          old_code: string | null;
          recipient_name: string | null;
          sale_id: string | null;
          status: string;
          token: string;
        };
        Insert: {
          balance_minor: number;
          branch_id: string;
          business_id: string;
          code: string;
          created_at?: string;
          created_by?: string | null;
          customer_id?: string | null;
          expires_on?: string | null;
          from_name?: string | null;
          id?: string;
          import_id?: string | null;
          initial_minor: number;
          message?: string | null;
          old_code?: string | null;
          recipient_name?: string | null;
          sale_id?: string | null;
          status?: string;
          token?: string;
        };
        Update: {
          balance_minor?: number;
          branch_id?: string;
          business_id?: string;
          code?: string;
          created_at?: string;
          created_by?: string | null;
          customer_id?: string | null;
          expires_on?: string | null;
          from_name?: string | null;
          id?: string;
          import_id?: string | null;
          initial_minor?: number;
          message?: string | null;
          old_code?: string | null;
          recipient_name?: string | null;
          sale_id?: string | null;
          status?: string;
          token?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'gift_cards_branch_id_fkey';
            columns: ['branch_id'];
            isOneToOne: false;
            referencedRelation: 'branches';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'gift_cards_business_id_fkey';
            columns: ['business_id'];
            isOneToOne: false;
            referencedRelation: 'businesses';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'gift_cards_created_by_fkey';
            columns: ['created_by'];
            isOneToOne: false;
            referencedRelation: 'members';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'gift_cards_customer_id_fkey';
            columns: ['customer_id'];
            isOneToOne: false;
            referencedRelation: 'customers';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'gift_cards_import_id_fkey';
            columns: ['import_id'];
            isOneToOne: false;
            referencedRelation: 'imports';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'gift_cards_sale_id_fkey';
            columns: ['sale_id'];
            isOneToOne: false;
            referencedRelation: 'sales';
            referencedColumns: ['id'];
          },
        ];
      };
      health_log: {
        Row: {
          business_id: string | null;
          created_at: string;
          detail: string | null;
          id: number;
          kind: string;
          ok: boolean;
          refused: string | null;
          screen: string | null;
          source: string | null;
          times: number;
          user_id: string | null;
        };
        Insert: {
          business_id?: string | null;
          created_at?: string;
          detail?: string | null;
          id?: never;
          kind: string;
          ok: boolean;
          refused?: string | null;
          screen?: string | null;
          source?: string | null;
          times?: number;
          user_id?: string | null;
        };
        Update: {
          business_id?: string | null;
          created_at?: string;
          detail?: string | null;
          id?: never;
          kind?: string;
          ok?: boolean;
          refused?: string | null;
          screen?: string | null;
          source?: string | null;
          times?: number;
          user_id?: string | null;
        };
        Relationships: [];
      };
      help_feature_requests: {
        Row: {
          asked_by: string | null;
          business_id: string;
          country_code: string | null;
          created_at: string;
          feature: string;
        };
        Insert: {
          asked_by?: string | null;
          business_id: string;
          country_code?: string | null;
          created_at?: string;
          feature: string;
        };
        Update: {
          asked_by?: string | null;
          business_id?: string;
          country_code?: string | null;
          created_at?: string;
          feature?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'help_feature_requests_business_id_fkey';
            columns: ['business_id'];
            isOneToOne: false;
            referencedRelation: 'businesses';
            referencedColumns: ['id'];
          },
        ];
      };
      help_feedback: {
        Row: {
          article_id: string;
          business_id: string;
          country_code: string | null;
          created_at: string;
          helped: boolean;
          id: number;
          language: string;
          message_id: string | null;
          role: string | null;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          article_id: string;
          business_id: string;
          country_code?: string | null;
          created_at?: string;
          helped: boolean;
          id?: never;
          language: string;
          message_id?: string | null;
          role?: string | null;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          article_id?: string;
          business_id?: string;
          country_code?: string | null;
          created_at?: string;
          helped?: boolean;
          id?: never;
          language?: string;
          message_id?: string | null;
          role?: string | null;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'help_feedback_business_id_fkey';
            columns: ['business_id'];
            isOneToOne: false;
            referencedRelation: 'businesses';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'help_feedback_message_id_fkey';
            columns: ['message_id'];
            isOneToOne: false;
            referencedRelation: 'support_messages';
            referencedColumns: ['id'];
          },
        ];
      };
      help_misses: {
        Row: {
          business_id: string | null;
          created_at: string;
          id: number;
          language: string;
          question: string;
          role: string | null;
          source: string;
        };
        Insert: {
          business_id?: string | null;
          created_at?: string;
          id?: never;
          language: string;
          question: string;
          role?: string | null;
          source: string;
        };
        Update: {
          business_id?: string | null;
          created_at?: string;
          id?: never;
          language?: string;
          question?: string;
          role?: string | null;
          source?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'help_misses_business_id_fkey';
            columns: ['business_id'];
            isOneToOne: false;
            referencedRelation: 'businesses';
            referencedColumns: ['id'];
          },
        ];
      };
      home_visits: {
        Row: {
          address: NonNullable<Json>;
          address_id: string | null;
          appointment_id: string;
          area_id: string | null;
          arrived_at: string | null;
          branch_id: string;
          business_id: string;
          created_at: string;
          distance_m: number | null;
          done_at: string | null;
          fee_by_hand: boolean;
          fee_minor: number;
          lat: number | null;
          lng: number | null;
          on_my_way_at: string | null;
          travel_after_min: number;
          travel_before_min: number;
        };
        Insert: {
          address?: NonNullable<Json>;
          address_id?: string | null;
          appointment_id: string;
          area_id?: string | null;
          arrived_at?: string | null;
          branch_id: string;
          business_id: string;
          created_at?: string;
          distance_m?: number | null;
          done_at?: string | null;
          fee_by_hand?: boolean;
          fee_minor?: number;
          lat?: number | null;
          lng?: number | null;
          on_my_way_at?: string | null;
          travel_after_min?: number;
          travel_before_min?: number;
        };
        Update: {
          address?: NonNullable<Json>;
          address_id?: string | null;
          appointment_id?: string;
          area_id?: string | null;
          arrived_at?: string | null;
          branch_id?: string;
          business_id?: string;
          created_at?: string;
          distance_m?: number | null;
          done_at?: string | null;
          fee_by_hand?: boolean;
          fee_minor?: number;
          lat?: number | null;
          lng?: number | null;
          on_my_way_at?: string | null;
          travel_after_min?: number;
          travel_before_min?: number;
        };
        Relationships: [
          {
            foreignKeyName: 'home_visits_address_id_fkey';
            columns: ['address_id'];
            isOneToOne: false;
            referencedRelation: 'customer_addresses';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'home_visits_appointment_id_fkey';
            columns: ['appointment_id'];
            isOneToOne: true;
            referencedRelation: 'appointment_blocks';
            referencedColumns: ['appointment_id'];
          },
          {
            foreignKeyName: 'home_visits_appointment_id_fkey';
            columns: ['appointment_id'];
            isOneToOne: true;
            referencedRelation: 'appointments';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'home_visits_area_id_fkey';
            columns: ['area_id'];
            isOneToOne: false;
            referencedRelation: 'service_areas';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'home_visits_branch_id_fkey';
            columns: ['branch_id'];
            isOneToOne: false;
            referencedRelation: 'branches';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'home_visits_business_id_fkey';
            columns: ['business_id'];
            isOneToOne: false;
            referencedRelation: 'businesses';
            referencedColumns: ['id'];
          },
        ];
      };
      hygiene_logs: {
        Row: {
          branch_id: string;
          business_date: string;
          business_id: string;
          checklist: NonNullable<Json>;
          created_at: string;
          evidence_path: string | null;
          id: string;
          note: string | null;
          signed_by: string | null;
        };
        Insert: {
          branch_id: string;
          business_date: string;
          business_id: string;
          checklist: NonNullable<Json>;
          created_at?: string;
          evidence_path?: string | null;
          id?: string;
          note?: string | null;
          signed_by?: string | null;
        };
        Update: {
          branch_id?: string;
          business_date?: string;
          business_id?: string;
          checklist?: NonNullable<Json>;
          created_at?: string;
          evidence_path?: string | null;
          id?: string;
          note?: string | null;
          signed_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'hygiene_logs_branch_id_fkey';
            columns: ['branch_id'];
            isOneToOne: false;
            referencedRelation: 'branches';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'hygiene_logs_business_id_fkey';
            columns: ['business_id'];
            isOneToOne: false;
            referencedRelation: 'businesses';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'hygiene_logs_signed_by_fkey';
            columns: ['signed_by'];
            isOneToOne: false;
            referencedRelation: 'members';
            referencedColumns: ['id'];
          },
        ];
      };
      import_file_reads: {
        Row: {
          admin_id: string;
          admin_name: string;
          business_id: string;
          id: string;
          read_at: string;
          request_id: string;
        };
        Insert: {
          admin_id: string;
          admin_name: string;
          business_id: string;
          id?: string;
          read_at?: string;
          request_id: string;
        };
        Update: {
          admin_id?: string;
          admin_name?: string;
          business_id?: string;
          id?: string;
          read_at?: string;
          request_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'import_file_reads_business_id_fkey';
            columns: ['business_id'];
            isOneToOne: false;
            referencedRelation: 'businesses';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'import_file_reads_request_id_fkey';
            columns: ['request_id'];
            isOneToOne: false;
            referencedRelation: 'import_requests';
            referencedColumns: ['id'];
          },
        ];
      };
      import_requests: {
        Row: {
          about: string;
          answer: string | null;
          branch_id: string;
          business_id: string;
          closed_at: string | null;
          consent_at: string;
          consent_by: string | null;
          created_at: string;
          delete_after: string;
          file_path: string | null;
          id: string;
          note: string | null;
          source: string;
          status: string;
        };
        Insert: {
          about: string;
          answer?: string | null;
          branch_id: string;
          business_id: string;
          closed_at?: string | null;
          consent_at?: string;
          consent_by?: string | null;
          created_at?: string;
          delete_after?: string;
          file_path?: string | null;
          id?: string;
          note?: string | null;
          source?: string;
          status?: string;
        };
        Update: {
          about?: string;
          answer?: string | null;
          branch_id?: string;
          business_id?: string;
          closed_at?: string | null;
          consent_at?: string;
          consent_by?: string | null;
          created_at?: string;
          delete_after?: string;
          file_path?: string | null;
          id?: string;
          note?: string | null;
          source?: string;
          status?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'import_requests_branch_id_fkey';
            columns: ['branch_id'];
            isOneToOne: false;
            referencedRelation: 'branches';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'import_requests_business_id_fkey';
            columns: ['business_id'];
            isOneToOne: false;
            referencedRelation: 'businesses';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'import_requests_consent_by_fkey';
            columns: ['consent_by'];
            isOneToOne: false;
            referencedRelation: 'members';
            referencedColumns: ['id'];
          },
        ];
      };
      import_rows: {
        Row: {
          filled: Json | null;
          import_id: string;
          kept: string | null;
          mark: string | null;
          record_id: string;
          result: string;
          row_no: number;
          table_name: string;
          value_minor: number | null;
        };
        Insert: {
          filled?: Json | null;
          import_id: string;
          kept?: string | null;
          mark?: string | null;
          record_id: string;
          result: string;
          row_no: number;
          table_name: string;
          value_minor?: number | null;
        };
        Update: {
          filled?: Json | null;
          import_id?: string;
          kept?: string | null;
          mark?: string | null;
          record_id?: string;
          result?: string;
          row_no?: number;
          table_name?: string;
          value_minor?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: 'import_rows_import_id_fkey';
            columns: ['import_id'];
            isOneToOne: false;
            referencedRelation: 'imports';
            referencedColumns: ['id'];
          },
        ];
      };
      imports: {
        Row: {
          branch_id: string;
          business_id: string;
          counts: NonNullable<Json>;
          created_at: string;
          created_by: string | null;
          file_mark: string | null;
          finished_at: string | null;
          id: string;
          kind: string;
          last_row: number;
          offers_ok: boolean;
          options: NonNullable<Json>;
          request_id: string | null;
          rows_total: number;
          source: string;
          status: string;
          undo_until: string | null;
          undone_at: string | null;
          import_tell: undefined | null;
        };
        Insert: {
          branch_id: string;
          business_id: string;
          counts?: NonNullable<Json>;
          created_at?: string;
          created_by?: string | null;
          file_mark?: string | null;
          finished_at?: string | null;
          id?: string;
          kind: string;
          last_row?: number;
          offers_ok?: boolean;
          options?: NonNullable<Json>;
          request_id?: string | null;
          rows_total: number;
          source: string;
          status?: string;
          undo_until?: string | null;
          undone_at?: string | null;
        };
        Update: {
          branch_id?: string;
          business_id?: string;
          counts?: NonNullable<Json>;
          created_at?: string;
          created_by?: string | null;
          file_mark?: string | null;
          finished_at?: string | null;
          id?: string;
          kind?: string;
          last_row?: number;
          offers_ok?: boolean;
          options?: NonNullable<Json>;
          request_id?: string | null;
          rows_total?: number;
          source?: string;
          status?: string;
          undo_until?: string | null;
          undone_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'imports_branch_id_fkey';
            columns: ['branch_id'];
            isOneToOne: false;
            referencedRelation: 'branches';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'imports_business_id_fkey';
            columns: ['business_id'];
            isOneToOne: false;
            referencedRelation: 'businesses';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'imports_created_by_fkey';
            columns: ['created_by'];
            isOneToOne: false;
            referencedRelation: 'members';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'imports_request_id_fkey';
            columns: ['request_id'];
            isOneToOne: false;
            referencedRelation: 'import_requests';
            referencedColumns: ['id'];
          },
        ];
      };
      inventory_items: {
        Row: {
          active: boolean;
          assigned_to: string | null;
          avg_unit_cost_minor: number;
          business_id: string;
          condition: string | null;
          created_at: string;
          gst_rate: number;
          hsn_code: string | null;
          id: string;
          kind: Database['public']['Enums']['item_kind'];
          location: string | null;
          montaji_reg_no: string | null;
          name: string;
          next_service_date: string | null;
          pack_size: number;
          reorder_level: number;
          sell_price_minor: number | null;
          tax_category: string;
          unit: string;
        };
        Insert: {
          active?: boolean;
          assigned_to?: string | null;
          avg_unit_cost_minor?: number;
          business_id: string;
          condition?: string | null;
          created_at?: string;
          gst_rate?: number;
          hsn_code?: string | null;
          id?: string;
          kind?: Database['public']['Enums']['item_kind'];
          location?: string | null;
          montaji_reg_no?: string | null;
          name: string;
          next_service_date?: string | null;
          pack_size?: number;
          reorder_level?: number;
          sell_price_minor?: number | null;
          tax_category?: string;
          unit?: string;
        };
        Update: {
          active?: boolean;
          assigned_to?: string | null;
          avg_unit_cost_minor?: number;
          business_id?: string;
          condition?: string | null;
          created_at?: string;
          gst_rate?: number;
          hsn_code?: string | null;
          id?: string;
          kind?: Database['public']['Enums']['item_kind'];
          location?: string | null;
          montaji_reg_no?: string | null;
          name?: string;
          next_service_date?: string | null;
          pack_size?: number;
          reorder_level?: number;
          sell_price_minor?: number | null;
          tax_category?: string;
          unit?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'inventory_items_business_id_fkey';
            columns: ['business_id'];
            isOneToOne: false;
            referencedRelation: 'businesses';
            referencedColumns: ['id'];
          },
        ];
      };
      invoice_counters: {
        Row: {
          last_seq: number;
          series: string;
          year: number;
        };
        Insert: {
          last_seq: number;
          series: string;
          year: number;
        };
        Update: {
          last_seq?: number;
          series?: string;
          year?: number;
        };
        Relationships: [];
      };
      journal_entries: {
        Row: {
          branch_id: string | null;
          business_date: string;
          business_id: string;
          created_at: string;
          created_by: string | null;
          id: string;
          memo: string | null;
          source_id: string | null;
          source_type: string;
        };
        Insert: {
          branch_id?: string | null;
          business_date: string;
          business_id: string;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          memo?: string | null;
          source_id?: string | null;
          source_type: string;
        };
        Update: {
          branch_id?: string | null;
          business_date?: string;
          business_id?: string;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          memo?: string | null;
          source_id?: string | null;
          source_type?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'journal_entries_branch_id_fkey';
            columns: ['branch_id'];
            isOneToOne: false;
            referencedRelation: 'branches';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'journal_entries_business_id_fkey';
            columns: ['business_id'];
            isOneToOne: false;
            referencedRelation: 'businesses';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'journal_entries_created_by_fkey';
            columns: ['created_by'];
            isOneToOne: false;
            referencedRelation: 'members';
            referencedColumns: ['id'];
          },
        ];
      };
      journal_lines: {
        Row: {
          account_id: string;
          credit_minor: number;
          debit_minor: number;
          entry_id: string;
          id: string;
        };
        Insert: {
          account_id: string;
          credit_minor?: number;
          debit_minor?: number;
          entry_id: string;
          id?: string;
        };
        Update: {
          account_id?: string;
          credit_minor?: number;
          debit_minor?: number;
          entry_id?: string;
          id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'journal_lines_account_id_fkey';
            columns: ['account_id'];
            isOneToOne: false;
            referencedRelation: 'accounts';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'journal_lines_entry_id_fkey';
            columns: ['entry_id'];
            isOneToOne: false;
            referencedRelation: 'journal_entries';
            referencedColumns: ['id'];
          },
        ];
      };
      leave_adjustments: {
        Row: {
          business_id: string;
          days: number;
          employee_id: string;
          leave_type_id: string;
          year_from: string;
        };
        Insert: {
          business_id: string;
          days: number;
          employee_id: string;
          leave_type_id: string;
          year_from: string;
        };
        Update: {
          business_id?: string;
          days?: number;
          employee_id?: string;
          leave_type_id?: string;
          year_from?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'leave_adjustments_business_id_fkey';
            columns: ['business_id'];
            isOneToOne: false;
            referencedRelation: 'businesses';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'leave_adjustments_employee_id_fkey';
            columns: ['employee_id'];
            isOneToOne: false;
            referencedRelation: 'employees';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'leave_adjustments_leave_type_id_fkey';
            columns: ['leave_type_id'];
            isOneToOne: false;
            referencedRelation: 'leave_types';
            referencedColumns: ['id'];
          },
        ];
      };
      leave_allowances: {
        Row: {
          business_id: string;
          days: number;
          employee_id: string;
          leave_type_id: string;
        };
        Insert: {
          business_id: string;
          days: number;
          employee_id: string;
          leave_type_id: string;
        };
        Update: {
          business_id?: string;
          days?: number;
          employee_id?: string;
          leave_type_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'leave_allowances_business_id_fkey';
            columns: ['business_id'];
            isOneToOne: false;
            referencedRelation: 'businesses';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'leave_allowances_employee_id_fkey';
            columns: ['employee_id'];
            isOneToOne: false;
            referencedRelation: 'employees';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'leave_allowances_leave_type_id_fkey';
            columns: ['leave_type_id'];
            isOneToOne: false;
            referencedRelation: 'leave_types';
            referencedColumns: ['id'];
          },
        ];
      };
      leave_types: {
        Row: {
          active: boolean;
          business_id: string;
          counts: string;
          created_at: string;
          id: string;
          key: string | null;
          name: string | null;
          pay: string;
          sort: number;
          leave_type_label: string | null;
        };
        Insert: {
          active?: boolean;
          business_id: string;
          counts?: string;
          created_at?: string;
          id?: string;
          key?: string | null;
          name?: string | null;
          pay?: string;
          sort?: number;
        };
        Update: {
          active?: boolean;
          business_id?: string;
          counts?: string;
          created_at?: string;
          id?: string;
          key?: string | null;
          name?: string | null;
          pay?: string;
          sort?: number;
        };
        Relationships: [
          {
            foreignKeyName: 'leave_types_business_id_fkey';
            columns: ['business_id'];
            isOneToOne: false;
            referencedRelation: 'businesses';
            referencedColumns: ['id'];
          },
        ];
      };
      leaves: {
        Row: {
          branch_id: string;
          business_id: string;
          created_at: string;
          decided_at: string | null;
          decided_by: string | null;
          decision_note: string | null;
          employee_id: string;
          end_date: string;
          half: string | null;
          id: string;
          leave_type_id: string;
          note: string | null;
          pay: string;
          requested_by: string | null;
          start_date: string;
          status: string;
          updated_at: string;
          leave_alert_data: Json | null;
        };
        Insert: {
          branch_id: string;
          business_id: string;
          created_at?: string;
          decided_at?: string | null;
          decided_by?: string | null;
          decision_note?: string | null;
          employee_id: string;
          end_date: string;
          half?: string | null;
          id?: string;
          leave_type_id: string;
          note?: string | null;
          pay: string;
          requested_by?: string | null;
          start_date: string;
          status?: string;
          updated_at?: string;
        };
        Update: {
          branch_id?: string;
          business_id?: string;
          created_at?: string;
          decided_at?: string | null;
          decided_by?: string | null;
          decision_note?: string | null;
          employee_id?: string;
          end_date?: string;
          half?: string | null;
          id?: string;
          leave_type_id?: string;
          note?: string | null;
          pay?: string;
          requested_by?: string | null;
          start_date?: string;
          status?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'leaves_branch_id_fkey';
            columns: ['branch_id'];
            isOneToOne: false;
            referencedRelation: 'branches';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'leaves_business_id_fkey';
            columns: ['business_id'];
            isOneToOne: false;
            referencedRelation: 'businesses';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'leaves_decided_by_fkey';
            columns: ['decided_by'];
            isOneToOne: false;
            referencedRelation: 'members';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'leaves_employee_id_fkey';
            columns: ['employee_id'];
            isOneToOne: false;
            referencedRelation: 'employees';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'leaves_leave_type_id_fkey';
            columns: ['leave_type_id'];
            isOneToOne: false;
            referencedRelation: 'leave_types';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'leaves_requested_by_fkey';
            columns: ['requested_by'];
            isOneToOne: false;
            referencedRelation: 'members';
            referencedColumns: ['id'];
          },
        ];
      };
      lower_price_countries: {
        Row: {
          country_code: string;
          created_at: string;
          created_by: string | null;
          dial_code: string;
          id: number;
          included: boolean;
          reason: string;
        };
        Insert: {
          country_code: string;
          created_at?: string;
          created_by?: string | null;
          dial_code: string;
          id?: never;
          included: boolean;
          reason: string;
        };
        Update: {
          country_code?: string;
          created_at?: string;
          created_by?: string | null;
          dial_code?: string;
          id?: never;
          included?: boolean;
          reason?: string;
        };
        Relationships: [];
      };
      loyalty_branches: {
        Row: {
          branch_id: string;
          business_id: string;
        };
        Insert: {
          branch_id: string;
          business_id: string;
        };
        Update: {
          branch_id?: string;
          business_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'loyalty_branches_branch_id_fkey';
            columns: ['branch_id'];
            isOneToOne: true;
            referencedRelation: 'branches';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'loyalty_branches_business_id_fkey';
            columns: ['business_id'];
            isOneToOne: false;
            referencedRelation: 'businesses';
            referencedColumns: ['id'];
          },
        ];
      };
      loyalty_entries: {
        Row: {
          approval_id: string | null;
          branch_id: string | null;
          business_date: string;
          business_id: string;
          created_at: string;
          created_by: string | null;
          customer_id: string;
          delta: number;
          expires_on: string | null;
          id: string;
          kind: string;
          note: string | null;
          reason: string;
          sale_id: string | null;
        };
        Insert: {
          approval_id?: string | null;
          branch_id?: string | null;
          business_date: string;
          business_id: string;
          created_at?: string;
          created_by?: string | null;
          customer_id: string;
          delta: number;
          expires_on?: string | null;
          id?: string;
          kind: string;
          note?: string | null;
          reason: string;
          sale_id?: string | null;
        };
        Update: {
          approval_id?: string | null;
          branch_id?: string | null;
          business_date?: string;
          business_id?: string;
          created_at?: string;
          created_by?: string | null;
          customer_id?: string;
          delta?: number;
          expires_on?: string | null;
          id?: string;
          kind?: string;
          note?: string | null;
          reason?: string;
          sale_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'loyalty_entries_approval_id_fkey';
            columns: ['approval_id'];
            isOneToOne: false;
            referencedRelation: 'approvals';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'loyalty_entries_branch_id_fkey';
            columns: ['branch_id'];
            isOneToOne: false;
            referencedRelation: 'branches';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'loyalty_entries_business_id_fkey';
            columns: ['business_id'];
            isOneToOne: false;
            referencedRelation: 'businesses';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'loyalty_entries_created_by_fkey';
            columns: ['created_by'];
            isOneToOne: false;
            referencedRelation: 'members';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'loyalty_entries_customer_id_fkey';
            columns: ['customer_id'];
            isOneToOne: false;
            referencedRelation: 'customers';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'loyalty_entries_sale_id_fkey';
            columns: ['sale_id'];
            isOneToOne: false;
            referencedRelation: 'sales';
            referencedColumns: ['id'];
          },
        ];
      };
      loyalty_services: {
        Row: {
          business_id: string;
          service_id: string;
        };
        Insert: {
          business_id: string;
          service_id: string;
        };
        Update: {
          business_id?: string;
          service_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'loyalty_services_business_id_fkey';
            columns: ['business_id'];
            isOneToOne: false;
            referencedRelation: 'businesses';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'loyalty_services_service_id_fkey';
            columns: ['service_id'];
            isOneToOne: true;
            referencedRelation: 'services';
            referencedColumns: ['id'];
          },
        ];
      };
      loyalty_settings: {
        Row: {
          all_branches: boolean;
          business_id: string;
          free_reward_commission: string;
          points_earn: number;
          points_earn_minor: number;
          points_expiry_months: number;
          points_min: number;
          points_on: boolean;
          points_per_unit: number;
          points_reward_minor: number;
          points_reward_points: number;
          stamp_expiry_months: number;
          stamp_reward: string;
          stamp_reward_bps: number | null;
          stamps_needed: number;
          stamps_on: boolean;
          updated_at: string;
          updated_by: string | null;
        };
        Insert: {
          all_branches?: boolean;
          business_id: string;
          free_reward_commission?: string;
          points_earn?: number;
          points_earn_minor?: number;
          points_expiry_months?: number;
          points_min?: number;
          points_on?: boolean;
          points_per_unit?: number;
          points_reward_minor?: number;
          points_reward_points?: number;
          stamp_expiry_months?: number;
          stamp_reward?: string;
          stamp_reward_bps?: number | null;
          stamps_needed?: number;
          stamps_on?: boolean;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          all_branches?: boolean;
          business_id?: string;
          free_reward_commission?: string;
          points_earn?: number;
          points_earn_minor?: number;
          points_expiry_months?: number;
          points_min?: number;
          points_on?: boolean;
          points_per_unit?: number;
          points_reward_minor?: number;
          points_reward_points?: number;
          stamp_expiry_months?: number;
          stamp_reward?: string;
          stamp_reward_bps?: number | null;
          stamps_needed?: number;
          stamps_on?: boolean;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'loyalty_settings_business_id_fkey';
            columns: ['business_id'];
            isOneToOne: true;
            referencedRelation: 'businesses';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'loyalty_settings_updated_by_fkey';
            columns: ['updated_by'];
            isOneToOne: false;
            referencedRelation: 'members';
            referencedColumns: ['id'];
          },
        ];
      };
      member_branches: {
        Row: {
          branch_id: string;
          member_id: string;
        };
        Insert: {
          branch_id: string;
          member_id: string;
        };
        Update: {
          branch_id?: string;
          member_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'member_branches_branch_id_fkey';
            columns: ['branch_id'];
            isOneToOne: false;
            referencedRelation: 'branches';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'member_branches_member_id_fkey';
            columns: ['member_id'];
            isOneToOne: false;
            referencedRelation: 'members';
            referencedColumns: ['id'];
          },
        ];
      };
      member_pins: {
        Row: {
          business_id: string;
          failed_count: number;
          locked_until: string | null;
          member_id: string;
          pin_hash: string;
          updated_at: string;
        };
        Insert: {
          business_id: string;
          failed_count?: number;
          locked_until?: string | null;
          member_id: string;
          pin_hash: string;
          updated_at?: string;
        };
        Update: {
          business_id?: string;
          failed_count?: number;
          locked_until?: string | null;
          member_id?: string;
          pin_hash?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'member_pins_business_id_fkey';
            columns: ['business_id'];
            isOneToOne: false;
            referencedRelation: 'businesses';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'member_pins_member_id_fkey';
            columns: ['member_id'];
            isOneToOne: true;
            referencedRelation: 'members';
            referencedColumns: ['id'];
          },
        ];
      };
      member_seen: {
        Row: {
          business_id: string;
          language: string | null;
          last_seen_at: string;
          member_id: string;
        };
        Insert: {
          business_id: string;
          language?: string | null;
          last_seen_at: string;
          member_id: string;
        };
        Update: {
          business_id?: string;
          language?: string | null;
          last_seen_at?: string;
          member_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'member_seen_business_id_fkey';
            columns: ['business_id'];
            isOneToOne: false;
            referencedRelation: 'businesses';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'member_seen_member_id_fkey';
            columns: ['member_id'];
            isOneToOne: true;
            referencedRelation: 'members';
            referencedColumns: ['id'];
          },
        ];
      };
      members: {
        Row: {
          active: boolean;
          business_id: string;
          created_at: string;
          default_branch_id: string | null;
          display_name: string;
          id: string;
          phone: string | null;
          role: Database['public']['Enums']['member_role'];
          user_id: string;
          username: string | null;
        };
        Insert: {
          active?: boolean;
          business_id: string;
          created_at?: string;
          default_branch_id?: string | null;
          display_name: string;
          id?: string;
          phone?: string | null;
          role: Database['public']['Enums']['member_role'];
          user_id: string;
          username?: string | null;
        };
        Update: {
          active?: boolean;
          business_id?: string;
          created_at?: string;
          default_branch_id?: string | null;
          display_name?: string;
          id?: string;
          phone?: string | null;
          role?: Database['public']['Enums']['member_role'];
          user_id?: string;
          username?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'members_business_id_fkey';
            columns: ['business_id'];
            isOneToOne: false;
            referencedRelation: 'businesses';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'members_default_branch_id_fkey';
            columns: ['default_branch_id'];
            isOneToOne: false;
            referencedRelation: 'branches';
            referencedColumns: ['id'];
          },
        ];
      };
      membership_branches: {
        Row: {
          branch_id: string;
          membership_id: string;
        };
        Insert: {
          branch_id: string;
          membership_id: string;
        };
        Update: {
          branch_id?: string;
          membership_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'membership_branches_branch_id_fkey';
            columns: ['branch_id'];
            isOneToOne: false;
            referencedRelation: 'branches';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'membership_branches_membership_id_fkey';
            columns: ['membership_id'];
            isOneToOne: false;
            referencedRelation: 'memberships';
            referencedColumns: ['id'];
          },
        ];
      };
      membership_pauses: {
        Row: {
          business_id: string;
          created_at: string;
          created_by: string | null;
          customer_membership_id: string;
          days: number;
          ends_on: string;
          id: string;
          reason: string;
          starts_on: string;
        };
        Insert: {
          business_id: string;
          created_at?: string;
          created_by?: string | null;
          customer_membership_id: string;
          days: number;
          ends_on: string;
          id?: string;
          reason: string;
          starts_on: string;
        };
        Update: {
          business_id?: string;
          created_at?: string;
          created_by?: string | null;
          customer_membership_id?: string;
          days?: number;
          ends_on?: string;
          id?: string;
          reason?: string;
          starts_on?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'membership_pauses_business_id_fkey';
            columns: ['business_id'];
            isOneToOne: false;
            referencedRelation: 'businesses';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'membership_pauses_created_by_fkey';
            columns: ['created_by'];
            isOneToOne: false;
            referencedRelation: 'members';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'membership_pauses_customer_membership_id_fkey';
            columns: ['customer_membership_id'];
            isOneToOne: false;
            referencedRelation: 'customer_memberships';
            referencedColumns: ['id'];
          },
        ];
      };
      membership_periods: {
        Row: {
          business_id: string;
          customer_membership_id: string;
          ends_on: string;
          id: string;
          paid_minor: number;
          refunded: boolean;
          sale_id: string;
          starts_on: string;
          tax_minor: number;
          value_minor: number;
          visits_allowed: number | null;
          visits_used: number;
        };
        Insert: {
          business_id: string;
          customer_membership_id: string;
          ends_on: string;
          id?: string;
          paid_minor: number;
          refunded?: boolean;
          sale_id: string;
          starts_on: string;
          tax_minor?: number;
          value_minor: number;
          visits_allowed?: number | null;
          visits_used?: number;
        };
        Update: {
          business_id?: string;
          customer_membership_id?: string;
          ends_on?: string;
          id?: string;
          paid_minor?: number;
          refunded?: boolean;
          sale_id?: string;
          starts_on?: string;
          tax_minor?: number;
          value_minor?: number;
          visits_allowed?: number | null;
          visits_used?: number;
        };
        Relationships: [
          {
            foreignKeyName: 'membership_periods_business_id_fkey';
            columns: ['business_id'];
            isOneToOne: false;
            referencedRelation: 'businesses';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'membership_periods_customer_membership_id_fkey';
            columns: ['customer_membership_id'];
            isOneToOne: false;
            referencedRelation: 'customer_memberships';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'membership_periods_sale_id_fkey';
            columns: ['sale_id'];
            isOneToOne: false;
            referencedRelation: 'sales';
            referencedColumns: ['id'];
          },
        ];
      };
      membership_services: {
        Row: {
          membership_id: string;
          service_id: string;
        };
        Insert: {
          membership_id: string;
          service_id: string;
        };
        Update: {
          membership_id?: string;
          service_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'membership_services_membership_id_fkey';
            columns: ['membership_id'];
            isOneToOne: false;
            referencedRelation: 'memberships';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'membership_services_service_id_fkey';
            columns: ['service_id'];
            isOneToOne: false;
            referencedRelation: 'services';
            referencedColumns: ['id'];
          },
        ];
      };
      memberships: {
        Row: {
          all_branches: boolean;
          all_services: boolean;
          at_home: boolean;
          benefit: string;
          business_id: string;
          carry_over: boolean;
          created_at: string;
          created_by: string | null;
          daily_limit: number | null;
          grace_days: number;
          id: string;
          joining_fee_minor: number | null;
          max_pause_days: number | null;
          min_months: number | null;
          monthly_price_minor: number;
          name: string;
          percent_bps: number | null;
          status: string;
          terms: string | null;
          updated_at: string;
          value_per_visit_minor: number | null;
          visits_per_month: number | null;
        };
        Insert: {
          all_branches?: boolean;
          all_services?: boolean;
          at_home?: boolean;
          benefit: string;
          business_id: string;
          carry_over?: boolean;
          created_at?: string;
          created_by?: string | null;
          daily_limit?: number | null;
          grace_days?: number;
          id?: string;
          joining_fee_minor?: number | null;
          max_pause_days?: number | null;
          min_months?: number | null;
          monthly_price_minor: number;
          name: string;
          percent_bps?: number | null;
          status?: string;
          terms?: string | null;
          updated_at?: string;
          value_per_visit_minor?: number | null;
          visits_per_month?: number | null;
        };
        Update: {
          all_branches?: boolean;
          all_services?: boolean;
          at_home?: boolean;
          benefit?: string;
          business_id?: string;
          carry_over?: boolean;
          created_at?: string;
          created_by?: string | null;
          daily_limit?: number | null;
          grace_days?: number;
          id?: string;
          joining_fee_minor?: number | null;
          max_pause_days?: number | null;
          min_months?: number | null;
          monthly_price_minor?: number;
          name?: string;
          percent_bps?: number | null;
          status?: string;
          terms?: string | null;
          updated_at?: string;
          value_per_visit_minor?: number | null;
          visits_per_month?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: 'memberships_business_id_fkey';
            columns: ['business_id'];
            isOneToOne: false;
            referencedRelation: 'businesses';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'memberships_created_by_fkey';
            columns: ['created_by'];
            isOneToOne: false;
            referencedRelation: 'members';
            referencedColumns: ['id'];
          },
        ];
      };
      notifications: {
        Row: {
          body: string;
          branch_id: string | null;
          business_id: string;
          created_at: string;
          data: NonNullable<Json>;
          dedupe_key: string | null;
          entity_id: string | null;
          entity_type: string | null;
          expires_at: string | null;
          id: string;
          member_id: string;
          next_push_at: string | null;
          push_failed_at: string | null;
          push_tries: number;
          pushed_at: string | null;
          read_at: string | null;
          title: string;
          type: string;
        };
        Insert: {
          body: string;
          branch_id?: string | null;
          business_id: string;
          created_at?: string;
          data?: NonNullable<Json>;
          dedupe_key?: string | null;
          entity_id?: string | null;
          entity_type?: string | null;
          expires_at?: string | null;
          id?: string;
          member_id: string;
          next_push_at?: string | null;
          push_failed_at?: string | null;
          push_tries?: number;
          pushed_at?: string | null;
          read_at?: string | null;
          title: string;
          type: string;
        };
        Update: {
          body?: string;
          branch_id?: string | null;
          business_id?: string;
          created_at?: string;
          data?: NonNullable<Json>;
          dedupe_key?: string | null;
          entity_id?: string | null;
          entity_type?: string | null;
          expires_at?: string | null;
          id?: string;
          member_id?: string;
          next_push_at?: string | null;
          push_failed_at?: string | null;
          push_tries?: number;
          pushed_at?: string | null;
          read_at?: string | null;
          title?: string;
          type?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'notifications_branch_id_fkey';
            columns: ['branch_id'];
            isOneToOne: false;
            referencedRelation: 'branches';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'notifications_business_id_fkey';
            columns: ['business_id'];
            isOneToOne: false;
            referencedRelation: 'businesses';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'notifications_member_id_fkey';
            columns: ['member_id'];
            isOneToOne: false;
            referencedRelation: 'members';
            referencedColumns: ['id'];
          },
        ];
      };
      old_visits: {
        Row: {
          amount_minor: number | null;
          branch_id: string;
          business_id: string;
          created_at: string;
          customer_id: string;
          id: string;
          import_id: string;
          staff_name: string | null;
          visited_on: string;
          what: string | null;
        };
        Insert: {
          amount_minor?: number | null;
          branch_id: string;
          business_id: string;
          created_at?: string;
          customer_id: string;
          id?: string;
          import_id: string;
          staff_name?: string | null;
          visited_on: string;
          what?: string | null;
        };
        Update: {
          amount_minor?: number | null;
          branch_id?: string;
          business_id?: string;
          created_at?: string;
          customer_id?: string;
          id?: string;
          import_id?: string;
          staff_name?: string | null;
          visited_on?: string;
          what?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'old_visits_branch_id_fkey';
            columns: ['branch_id'];
            isOneToOne: false;
            referencedRelation: 'branches';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'old_visits_business_id_fkey';
            columns: ['business_id'];
            isOneToOne: false;
            referencedRelation: 'businesses';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'old_visits_customer_id_fkey';
            columns: ['customer_id'];
            isOneToOne: false;
            referencedRelation: 'customers';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'old_visits_import_id_fkey';
            columns: ['import_id'];
            isOneToOne: false;
            referencedRelation: 'imports';
            referencedColumns: ['id'];
          },
        ];
      };
      owner_contacts: {
        Row: {
          created_at: string;
          phone: string;
          source: string;
          updated_at: string;
          user_id: string;
          whatsapp_ok: boolean;
          whatsapp_ok_at: string | null;
        };
        Insert: {
          created_at?: string;
          phone: string;
          source?: string;
          updated_at?: string;
          user_id: string;
          whatsapp_ok?: boolean;
          whatsapp_ok_at?: string | null;
        };
        Update: {
          created_at?: string;
          phone?: string;
          source?: string;
          updated_at?: string;
          user_id?: string;
          whatsapp_ok?: boolean;
          whatsapp_ok_at?: string | null;
        };
        Relationships: [];
      };
      owner_emails: {
        Row: {
          answer_due: boolean;
          next_try_at: string | null;
          sent_at: string | null;
          stopped: string | null;
          tries: number | null;
          unclear_on: string | null;
          why: string | null;
          business_id: string | null;
          claimed_at: string | null;
          created_at: string;
          created_by: string | null;
          data: NonNullable<Json>;
          id: string;
          kind: string;
          language: string;
          user_id: string;
        };
        Insert: {
          answer_due?: boolean;
          next_try_at?: string | null;
          sent_at?: string | null;
          stopped?: string | null;
          tries?: number | null;
          unclear_on?: string | null;
          why?: string | null;
          business_id?: string | null;
          claimed_at?: string | null;
          created_at?: string;
          created_by?: string | null;
          data?: NonNullable<Json>;
          id?: string;
          kind: string;
          language?: string;
          user_id: string;
        };
        Update: {
          answer_due?: boolean;
          next_try_at?: string | null;
          sent_at?: string | null;
          stopped?: string | null;
          tries?: number | null;
          unclear_on?: string | null;
          why?: string | null;
          business_id?: string | null;
          claimed_at?: string | null;
          created_at?: string;
          created_by?: string | null;
          data?: NonNullable<Json>;
          id?: string;
          kind?: string;
          language?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'owner_emails_business_id_fkey';
            columns: ['business_id'];
            isOneToOne: false;
            referencedRelation: 'businesses';
            referencedColumns: ['id'];
          },
        ];
      };
      package_branches: {
        Row: {
          branch_id: string;
          package_id: string;
        };
        Insert: {
          branch_id: string;
          package_id: string;
        };
        Update: {
          branch_id?: string;
          package_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'package_branches_branch_id_fkey';
            columns: ['branch_id'];
            isOneToOne: false;
            referencedRelation: 'branches';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'package_branches_package_id_fkey';
            columns: ['package_id'];
            isOneToOne: false;
            referencedRelation: 'packages';
            referencedColumns: ['id'];
          },
        ];
      };
      package_items: {
        Row: {
          package_id: string;
          service_id: string;
          sessions: number;
          sizes: string[] | null;
        };
        Insert: {
          package_id: string;
          service_id: string;
          sessions: number;
          sizes?: string[] | null;
        };
        Update: {
          package_id?: string;
          service_id?: string;
          sessions?: number;
          sizes?: string[] | null;
        };
        Relationships: [
          {
            foreignKeyName: 'package_items_package_id_fkey';
            columns: ['package_id'];
            isOneToOne: false;
            referencedRelation: 'packages';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'package_items_service_id_fkey';
            columns: ['service_id'];
            isOneToOne: false;
            referencedRelation: 'services';
            referencedColumns: ['id'];
          },
        ];
      };
      packages: {
        Row: {
          all_branches: boolean;
          at_home: boolean;
          business_id: string;
          created_at: string;
          created_by: string | null;
          id: string;
          name: string;
          price_minor: number;
          shareable: boolean;
          status: string;
          terms: string | null;
          updated_at: string;
          valid_months: number | null;
        };
        Insert: {
          all_branches?: boolean;
          at_home?: boolean;
          business_id: string;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          name: string;
          price_minor: number;
          shareable?: boolean;
          status?: string;
          terms?: string | null;
          updated_at?: string;
          valid_months?: number | null;
        };
        Update: {
          all_branches?: boolean;
          at_home?: boolean;
          business_id?: string;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          name?: string;
          price_minor?: number;
          shareable?: boolean;
          status?: string;
          terms?: string | null;
          updated_at?: string;
          valid_months?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: 'packages_business_id_fkey';
            columns: ['business_id'];
            isOneToOne: false;
            referencedRelation: 'businesses';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'packages_created_by_fkey';
            columns: ['created_by'];
            isOneToOne: false;
            referencedRelation: 'members';
            referencedColumns: ['id'];
          },
        ];
      };
      payment_marks: {
        Row: {
          event_id: string;
          mark: string | null;
          marked_at: string;
          marked_by: string | null;
          reason: string;
        };
        Insert: {
          event_id: string;
          mark?: string | null;
          marked_at?: string;
          marked_by?: string | null;
          reason: string;
        };
        Update: {
          event_id?: string;
          mark?: string | null;
          marked_at?: string;
          marked_by?: string | null;
          reason?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'payment_marks_event_id_fkey';
            columns: ['event_id'];
            isOneToOne: true;
            referencedRelation: 'plan_events';
            referencedColumns: ['id'];
          },
        ];
      };
      payroll_adjustments: {
        Row: {
          amount_minor: number;
          branch_id: string;
          business_date: string;
          business_id: string;
          client_ref: string | null;
          created_at: string;
          created_by: string | null;
          employee_id: string;
          id: string;
          kind: string;
          method: Database['public']['Enums']['payment_method'] | null;
          note: string | null;
          period: string;
          reverse_reason: string | null;
          status: string;
        };
        Insert: {
          amount_minor: number;
          branch_id: string;
          business_date: string;
          business_id: string;
          client_ref?: string | null;
          created_at?: string;
          created_by?: string | null;
          employee_id: string;
          id?: string;
          kind: string;
          method?: Database['public']['Enums']['payment_method'] | null;
          note?: string | null;
          period: string;
          reverse_reason?: string | null;
          status?: string;
        };
        Update: {
          amount_minor?: number;
          branch_id?: string;
          business_date?: string;
          business_id?: string;
          client_ref?: string | null;
          created_at?: string;
          created_by?: string | null;
          employee_id?: string;
          id?: string;
          kind?: string;
          method?: Database['public']['Enums']['payment_method'] | null;
          note?: string | null;
          period?: string;
          reverse_reason?: string | null;
          status?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'payroll_adjustments_branch_id_fkey';
            columns: ['branch_id'];
            isOneToOne: false;
            referencedRelation: 'branches';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'payroll_adjustments_business_id_fkey';
            columns: ['business_id'];
            isOneToOne: false;
            referencedRelation: 'businesses';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'payroll_adjustments_created_by_fkey';
            columns: ['created_by'];
            isOneToOne: false;
            referencedRelation: 'members';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'payroll_adjustments_employee_id_fkey';
            columns: ['employee_id'];
            isOneToOne: false;
            referencedRelation: 'employees';
            referencedColumns: ['id'];
          },
        ];
      };
      payroll_lines: {
        Row: {
          advances_minor: number;
          base_minor: number;
          bonus_minor: number;
          branch_id: string;
          business_id: string;
          commission_minor: number;
          days_employed: number | null;
          days_in_month: number | null;
          deductions_minor: number;
          employee_id: string;
          id: string;
          leave_minor: number;
          net_minor: number;
          paid_at: string | null;
          paid_by: string | null;
          paid_method: Database['public']['Enums']['payment_method'] | null;
          paid_on: string | null;
          run_id: string;
          wps_evidence_path: string | null;
          wps_status: string;
        };
        Insert: {
          advances_minor?: number;
          base_minor?: number;
          bonus_minor?: number;
          branch_id: string;
          business_id: string;
          commission_minor?: number;
          days_employed?: number | null;
          days_in_month?: number | null;
          deductions_minor?: number;
          employee_id: string;
          id?: string;
          leave_minor?: number;
          net_minor: number;
          paid_at?: string | null;
          paid_by?: string | null;
          paid_method?: Database['public']['Enums']['payment_method'] | null;
          paid_on?: string | null;
          run_id: string;
          wps_evidence_path?: string | null;
          wps_status?: string;
        };
        Update: {
          advances_minor?: number;
          base_minor?: number;
          bonus_minor?: number;
          branch_id?: string;
          business_id?: string;
          commission_minor?: number;
          days_employed?: number | null;
          days_in_month?: number | null;
          deductions_minor?: number;
          employee_id?: string;
          id?: string;
          leave_minor?: number;
          net_minor?: number;
          paid_at?: string | null;
          paid_by?: string | null;
          paid_method?: Database['public']['Enums']['payment_method'] | null;
          paid_on?: string | null;
          run_id?: string;
          wps_evidence_path?: string | null;
          wps_status?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'payroll_lines_branch_id_fkey';
            columns: ['branch_id'];
            isOneToOne: false;
            referencedRelation: 'branches';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'payroll_lines_business_id_fkey';
            columns: ['business_id'];
            isOneToOne: false;
            referencedRelation: 'businesses';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'payroll_lines_employee_id_fkey';
            columns: ['employee_id'];
            isOneToOne: false;
            referencedRelation: 'employees';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'payroll_lines_paid_by_fkey';
            columns: ['paid_by'];
            isOneToOne: false;
            referencedRelation: 'members';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'payroll_lines_run_id_fkey';
            columns: ['run_id'];
            isOneToOne: false;
            referencedRelation: 'payroll_runs';
            referencedColumns: ['id'];
          },
        ];
      };
      payroll_runs: {
        Row: {
          approved_at: string | null;
          approved_by: string | null;
          approved_early_reason: string | null;
          business_id: string;
          generated_at: string;
          generated_by: string | null;
          id: string;
          period: string;
          status: string;
        };
        Insert: {
          approved_at?: string | null;
          approved_by?: string | null;
          approved_early_reason?: string | null;
          business_id: string;
          generated_at?: string;
          generated_by?: string | null;
          id?: string;
          period: string;
          status?: string;
        };
        Update: {
          approved_at?: string | null;
          approved_by?: string | null;
          approved_early_reason?: string | null;
          business_id?: string;
          generated_at?: string;
          generated_by?: string | null;
          id?: string;
          period?: string;
          status?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'payroll_runs_approved_by_fkey';
            columns: ['approved_by'];
            isOneToOne: false;
            referencedRelation: 'members';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'payroll_runs_business_id_fkey';
            columns: ['business_id'];
            isOneToOne: false;
            referencedRelation: 'businesses';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'payroll_runs_generated_by_fkey';
            columns: ['generated_by'];
            isOneToOne: false;
            referencedRelation: 'members';
            referencedColumns: ['id'];
          },
        ];
      };
      periods: {
        Row: {
          business_id: string;
          closed_at: string | null;
          closed_by: string | null;
          month: string;
          reopened_reason: string | null;
          status: string;
        };
        Insert: {
          business_id: string;
          closed_at?: string | null;
          closed_by?: string | null;
          month: string;
          reopened_reason?: string | null;
          status?: string;
        };
        Update: {
          business_id?: string;
          closed_at?: string | null;
          closed_by?: string | null;
          month?: string;
          reopened_reason?: string | null;
          status?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'periods_business_id_fkey';
            columns: ['business_id'];
            isOneToOne: false;
            referencedRelation: 'businesses';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'periods_closed_by_fkey';
            columns: ['closed_by'];
            isOneToOne: false;
            referencedRelation: 'members';
            referencedColumns: ['id'];
          },
        ];
      };
      pet_reminders: {
        Row: {
          branch_id: string;
          business_id: string;
          created_at: string;
          id: string;
          pet_id: string;
          reminded_by: string | null;
          reminded_on: string;
        };
        Insert: {
          branch_id: string;
          business_id: string;
          created_at?: string;
          id?: string;
          pet_id: string;
          reminded_by?: string | null;
          reminded_on: string;
        };
        Update: {
          branch_id?: string;
          business_id?: string;
          created_at?: string;
          id?: string;
          pet_id?: string;
          reminded_by?: string | null;
          reminded_on?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'pet_reminders_branch_id_fkey';
            columns: ['branch_id'];
            isOneToOne: false;
            referencedRelation: 'branches';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'pet_reminders_business_id_fkey';
            columns: ['business_id'];
            isOneToOne: false;
            referencedRelation: 'businesses';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'pet_reminders_pet_id_fkey';
            columns: ['pet_id'];
            isOneToOne: false;
            referencedRelation: 'pets';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'pet_reminders_reminded_by_fkey';
            columns: ['reminded_by'];
            isOneToOne: false;
            referencedRelation: 'members';
            referencedColumns: ['id'];
          },
        ];
      };
      pet_settings: {
        Row: {
          business_id: string;
          large_max_g: number;
          medium_max_g: number;
          rebook_days: number;
          required_cat: string[];
          required_dog: string[];
          small_max_g: number;
          updated_at: string;
          vaccination_block: boolean;
          vaccinations_chosen: boolean;
          weight_unit: string;
        };
        Insert: {
          business_id: string;
          large_max_g?: number;
          medium_max_g?: number;
          rebook_days?: number;
          required_cat?: string[];
          required_dog?: string[];
          small_max_g?: number;
          updated_at?: string;
          vaccination_block?: boolean;
          vaccinations_chosen?: boolean;
          weight_unit?: string;
        };
        Update: {
          business_id?: string;
          large_max_g?: number;
          medium_max_g?: number;
          rebook_days?: number;
          required_cat?: string[];
          required_dog?: string[];
          small_max_g?: number;
          updated_at?: string;
          vaccination_block?: boolean;
          vaccinations_chosen?: boolean;
          weight_unit?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'pet_settings_business_id_fkey';
            columns: ['business_id'];
            isOneToOne: true;
            referencedRelation: 'businesses';
            referencedColumns: ['id'];
          },
        ];
      };
      pet_vaccinations: {
        Row: {
          business_id: string;
          created_at: string;
          created_by: string | null;
          expires_on: string;
          given_on: string | null;
          id: string;
          name: string;
          pet_id: string;
          reminded_at: string | null;
          reminded_by: string | null;
          removed_at: string | null;
        };
        Insert: {
          business_id: string;
          created_at?: string;
          created_by?: string | null;
          expires_on: string;
          given_on?: string | null;
          id?: string;
          name: string;
          pet_id: string;
          reminded_at?: string | null;
          reminded_by?: string | null;
          removed_at?: string | null;
        };
        Update: {
          business_id?: string;
          created_at?: string;
          created_by?: string | null;
          expires_on?: string;
          given_on?: string | null;
          id?: string;
          name?: string;
          pet_id?: string;
          reminded_at?: string | null;
          reminded_by?: string | null;
          removed_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'pet_vaccinations_business_id_fkey';
            columns: ['business_id'];
            isOneToOne: false;
            referencedRelation: 'businesses';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'pet_vaccinations_created_by_fkey';
            columns: ['created_by'];
            isOneToOne: false;
            referencedRelation: 'members';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'pet_vaccinations_pet_id_fkey';
            columns: ['pet_id'];
            isOneToOne: false;
            referencedRelation: 'pets';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'pet_vaccinations_reminded_by_fkey';
            columns: ['reminded_by'];
            isOneToOne: false;
            referencedRelation: 'members';
            referencedColumns: ['id'];
          },
        ];
      };
      pets: {
        Row: {
          allergies: string | null;
          born_on: string | null;
          breed: string | null;
          business_id: string;
          coat: string | null;
          created_at: string;
          created_by: string | null;
          customer_id: string;
          gone_at: string | null;
          id: string;
          kind: string;
          name: string;
          notes: string | null;
          rebook_days: number | null;
          size: string | null;
          updated_at: string;
          warnings: string[];
          weight_g: number | null;
        };
        Insert: {
          allergies?: string | null;
          born_on?: string | null;
          breed?: string | null;
          business_id: string;
          coat?: string | null;
          created_at?: string;
          created_by?: string | null;
          customer_id: string;
          gone_at?: string | null;
          id?: string;
          kind: string;
          name: string;
          notes?: string | null;
          rebook_days?: number | null;
          size?: string | null;
          updated_at?: string;
          warnings?: string[];
          weight_g?: number | null;
        };
        Update: {
          allergies?: string | null;
          born_on?: string | null;
          breed?: string | null;
          business_id?: string;
          coat?: string | null;
          created_at?: string;
          created_by?: string | null;
          customer_id?: string;
          gone_at?: string | null;
          id?: string;
          kind?: string;
          name?: string;
          notes?: string | null;
          rebook_days?: number | null;
          size?: string | null;
          updated_at?: string;
          warnings?: string[];
          weight_g?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: 'pets_business_id_fkey';
            columns: ['business_id'];
            isOneToOne: false;
            referencedRelation: 'businesses';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'pets_created_by_fkey';
            columns: ['created_by'];
            isOneToOne: false;
            referencedRelation: 'members';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'pets_customer_id_fkey';
            columns: ['customer_id'];
            isOneToOne: false;
            referencedRelation: 'customers';
            referencedColumns: ['id'];
          },
        ];
      };
      phone_checks: {
        Row: {
          created_at: string;
          source_hash: string;
        };
        Insert: {
          created_at?: string;
          source_hash: string;
        };
        Update: {
          created_at?: string;
          source_hash?: string;
        };
        Relationships: [];
      };
      phone_rules: {
        Row: {
          country_code: string;
          dial: string;
          max_len: number;
          min_len: number;
          trunk: string;
        };
        Insert: {
          country_code: string;
          dial: string;
          max_len: number;
          min_len: number;
          trunk: string;
        };
        Update: {
          country_code?: string;
          dial?: string;
          max_len?: number;
          min_len?: number;
          trunk?: string;
        };
        Relationships: [];
      };
      pilot_applications: {
        Row: {
          alerted_at: string | null;
          area: string | null;
          code: string | null;
          created_at: string;
          decided_at: string | null;
          decided_by: string | null;
          emirate: string;
          id: string;
          language: string;
          name: string;
          salon_name: string;
          salon_type: string;
          source_hash: string | null;
          staff_count: number;
          status: string;
          whatsapp: string;
          whatsapp_ok: boolean;
          whatsapp_ok_at: string | null;
        };
        Insert: {
          alerted_at?: string | null;
          area?: string | null;
          code?: string | null;
          created_at?: string;
          decided_at?: string | null;
          decided_by?: string | null;
          emirate: string;
          id?: string;
          language: string;
          name: string;
          salon_name: string;
          salon_type: string;
          source_hash?: string | null;
          staff_count: number;
          status?: string;
          whatsapp: string;
          whatsapp_ok?: boolean;
          whatsapp_ok_at?: string | null;
        };
        Update: {
          alerted_at?: string | null;
          area?: string | null;
          code?: string | null;
          created_at?: string;
          decided_at?: string | null;
          decided_by?: string | null;
          emirate?: string;
          id?: string;
          language?: string;
          name?: string;
          salon_name?: string;
          salon_type?: string;
          source_hash?: string | null;
          staff_count?: number;
          status?: string;
          whatsapp?: string;
          whatsapp_ok?: boolean;
          whatsapp_ok_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'pilot_applications_code_fkey';
            columns: ['code'];
            isOneToOne: false;
            referencedRelation: 'pilot_codes';
            referencedColumns: ['code'];
          },
        ];
      };
      pilot_code_attempts: {
        Row: {
          at: string;
          user_id: string;
        };
        Insert: {
          at?: string;
          user_id: string;
        };
        Update: {
          at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      pilot_codes: {
        Row: {
          code: string;
          created_at: string;
          created_by: string | null;
          days: number;
          disabled_at: string | null;
          expires_on: string | null;
          max_uses: number;
          note: string | null;
        };
        Insert: {
          code: string;
          created_at?: string;
          created_by?: string | null;
          days: number;
          disabled_at?: string | null;
          expires_on?: string | null;
          max_uses?: number;
          note?: string | null;
        };
        Update: {
          code?: string;
          created_at?: string;
          created_by?: string | null;
          days?: number;
          disabled_at?: string | null;
          expires_on?: string | null;
          max_uses?: number;
          note?: string | null;
        };
        Relationships: [];
      };
      pilot_redemptions: {
        Row: {
          business_id: string;
          code: string;
          created_at: string;
          free_until: string;
          id: string;
          redeemed_by: string | null;
        };
        Insert: {
          business_id: string;
          code: string;
          created_at?: string;
          free_until: string;
          id?: string;
          redeemed_by?: string | null;
        };
        Update: {
          business_id?: string;
          code?: string;
          created_at?: string;
          free_until?: string;
          id?: string;
          redeemed_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'pilot_redemptions_business_id_fkey';
            columns: ['business_id'];
            isOneToOne: true;
            referencedRelation: 'businesses';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'pilot_redemptions_code_fkey';
            columns: ['code'];
            isOneToOne: false;
            referencedRelation: 'pilot_codes';
            referencedColumns: ['code'];
          },
        ];
      };
      plan_events: {
        Row: {
          alerted_at: string | null;
          amount_minor: number | null;
          business_id: string | null;
          created_at: string;
          created_by: string | null;
          credit_minor: number;
          credited_on: string | null;
          currency: string | null;
          deleted_salon: string | null;
          event_no: number | null;
          id: string;
          kind: string;
          method: string | null;
          months: number | null;
          note: string | null;
          paid_from: string | null;
          paid_until: string | null;
          plan: string | null;
          price_list: string | null;
          price_minor: number | null;
        };
        Insert: {
          alerted_at?: string | null;
          amount_minor?: number | null;
          business_id?: string | null;
          created_at?: string;
          created_by?: string | null;
          credit_minor?: number;
          credited_on?: string | null;
          currency?: string | null;
          deleted_salon?: string | null;
          event_no?: number | null;
          id?: string;
          kind: string;
          method?: string | null;
          months?: number | null;
          note?: string | null;
          paid_from?: string | null;
          paid_until?: string | null;
          plan?: string | null;
          price_list?: string | null;
          price_minor?: number | null;
        };
        Update: {
          alerted_at?: string | null;
          amount_minor?: number | null;
          business_id?: string | null;
          created_at?: string;
          created_by?: string | null;
          credit_minor?: number;
          credited_on?: string | null;
          currency?: string | null;
          deleted_salon?: string | null;
          event_no?: number | null;
          id?: string;
          kind?: string;
          method?: string | null;
          months?: number | null;
          note?: string | null;
          paid_from?: string | null;
          paid_until?: string | null;
          plan?: string | null;
          price_list?: string | null;
          price_minor?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: 'plan_events_business_id_fkey';
            columns: ['business_id'];
            isOneToOne: false;
            referencedRelation: 'businesses';
            referencedColumns: ['id'];
          },
        ];
      };
      plan_invoices: {
        Row: {
          amount_minor: number;
          business_id: string | null;
          buyer: NonNullable<Json>;
          created_at: string;
          currency: string;
          event_id: string;
          id: string;
          issued_on: string;
          method: string;
          months: number | null;
          net_minor: number;
          number: string | null;
          period_from: string | null;
          period_to: string | null;
          seller: NonNullable<Json>;
          seq: number;
          series: string;
          tax_minor: number;
          tax_mode: string;
          tax_rate_bps: number | null;
          year: number;
        };
        Insert: {
          amount_minor: number;
          business_id?: string | null;
          buyer: NonNullable<Json>;
          created_at?: string;
          currency: string;
          event_id: string;
          id?: string;
          issued_on: string;
          method: string;
          months?: number | null;
          net_minor: number;
          number?: never;
          period_from?: string | null;
          period_to?: string | null;
          seller: NonNullable<Json>;
          seq: number;
          series: string;
          tax_minor: number;
          tax_mode: string;
          tax_rate_bps?: number | null;
          year: number;
        };
        Update: {
          amount_minor?: number;
          business_id?: string | null;
          buyer?: NonNullable<Json>;
          created_at?: string;
          currency?: string;
          event_id?: string;
          id?: string;
          issued_on?: string;
          method?: string;
          months?: number | null;
          net_minor?: number;
          number?: never;
          period_from?: string | null;
          period_to?: string | null;
          seller?: NonNullable<Json>;
          seq?: number;
          series?: string;
          tax_minor?: number;
          tax_mode?: string;
          tax_rate_bps?: number | null;
          year?: number;
        };
        Relationships: [
          {
            foreignKeyName: 'plan_invoices_business_id_fkey';
            columns: ['business_id'];
            isOneToOne: false;
            referencedRelation: 'businesses';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'plan_invoices_event_id_fkey';
            columns: ['event_id'];
            isOneToOne: true;
            referencedRelation: 'plan_events';
            referencedColumns: ['id'];
          },
        ];
      };
      plan_list_prices: {
        Row: {
          branch_minor: number;
          created_at: string;
          created_by: string | null;
          id: number;
          included_people: number;
          months: number;
          person_minor: number;
          plan: string;
          price_list: string;
          reason: string;
        };
        Insert: {
          branch_minor: number;
          created_at?: string;
          created_by?: string | null;
          id?: never;
          included_people: number;
          months: number;
          person_minor?: number;
          plan: string;
          price_list: string;
          reason: string;
        };
        Update: {
          branch_minor?: number;
          created_at?: string;
          created_by?: string | null;
          id?: never;
          included_people?: number;
          months?: number;
          person_minor?: number;
          plan?: string;
          price_list?: string;
          reason?: string;
        };
        Relationships: [];
      };
      plan_prices: {
        Row: {
          branch_minor: number | null;
          created_at: string;
          created_by: string | null;
          currency: string;
          id: number;
          login_minor: number | null;
          months: number;
          reason: string | null;
        };
        Insert: {
          branch_minor?: number | null;
          created_at?: string;
          created_by?: string | null;
          currency: string;
          id?: never;
          login_minor?: number | null;
          months: number;
          reason?: string | null;
        };
        Update: {
          branch_minor?: number | null;
          created_at?: string;
          created_by?: string | null;
          currency?: string;
          id?: never;
          login_minor?: number | null;
          months?: number;
          reason?: string | null;
        };
        Relationships: [];
      };
      plan_refunds: {
        Row: {
          amount_minor: number;
          business_id: string | null;
          created_at: string;
          created_by: string | null;
          creem_refund_id: string | null;
          currency: string;
          event_id: string;
          id: string;
          reason: string;
          source: string;
        };
        Insert: {
          amount_minor: number;
          business_id?: string | null;
          created_at?: string;
          created_by?: string | null;
          creem_refund_id?: string | null;
          currency: string;
          event_id: string;
          id?: string;
          reason: string;
          source: string;
        };
        Update: {
          amount_minor?: number;
          business_id?: string | null;
          created_at?: string;
          created_by?: string | null;
          creem_refund_id?: string | null;
          currency?: string;
          event_id?: string;
          id?: string;
          reason?: string;
          source?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'plan_refunds_business_id_fkey';
            columns: ['business_id'];
            isOneToOne: false;
            referencedRelation: 'businesses';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'plan_refunds_event_id_fkey';
            columns: ['event_id'];
            isOneToOne: false;
            referencedRelation: 'plan_events';
            referencedColumns: ['id'];
          },
        ];
      };
      platform_admins: {
        Row: {
          connected_at: string | null;
          created_at: string;
          second_step: boolean;
          user_id: string;
        };
        Insert: {
          connected_at?: string | null;
          created_at?: string;
          second_step?: boolean;
          user_id: string;
        };
        Update: {
          connected_at?: string | null;
          created_at?: string;
          second_step?: boolean;
          user_id?: string;
        };
        Relationships: [];
      };
      platform_audit: {
        Row: {
          action: string;
          actor: string | null;
          after: Json | null;
          before: Json | null;
          business_id: string | null;
          created_at: string;
          id: string;
          subject: string | null;
        };
        Insert: {
          action: string;
          actor?: string | null;
          after?: Json | null;
          before?: Json | null;
          business_id?: string | null;
          created_at?: string;
          id?: string;
          subject?: string | null;
        };
        Update: {
          action?: string;
          actor?: string | null;
          after?: Json | null;
          before?: Json | null;
          business_id?: string | null;
          created_at?: string;
          id?: string;
          subject?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'platform_audit_business_id_fkey';
            columns: ['business_id'];
            isOneToOne: false;
            referencedRelation: 'businesses';
            referencedColumns: ['id'];
          },
        ];
      };
      platform_settings: {
        Row: {
          bank_account_name: string | null;
          bank_iban: string | null;
          bank_name: string | null;
          bank_swift: string | null;
          bank_transfer: boolean;
          billing_enabled: boolean;
          card_payments: string;
          company_address: string;
          company_address_ar: string;
          company_authority: string;
          company_name: string;
          company_name_ar: string;
          company_trn: string;
          company_type: string;
          currency: string;
          data_region: string;
          extra_person_minor: number;
          id: boolean;
          included_people: number;
          intl_currency: string;
          intl_extra_person_minor: number;
          intl_price_per_branch_minor: number;
          licence_expires_on: string | null;
          licence_number: string;
          licence_reminded_for: string | null;
          new_plans_on: boolean;
          offers_day_on: boolean;
          papers_until: string | null;
          pay_link_url: string | null;
          pay_note: string | null;
          pilot_free_days: number;
          pilot_max_salons: number;
          price_per_branch_minor: number;
          public_free_days: number;
          reporting_currency: string;
          retention_months: number;
          support_assistant: boolean;
          support_email: string;
          support_hours: string;
          support_phone: string;
          privacy_updated: string;
          terms_updated: string;
          terms_version: string;
          trial_days: number;
          vat_registered: boolean;
          whatsapp_message: string;
          whatsapp_number: string;
        };
        Insert: {
          bank_account_name?: string | null;
          bank_iban?: string | null;
          bank_name?: string | null;
          bank_swift?: string | null;
          bank_transfer?: boolean;
          billing_enabled?: boolean;
          card_payments?: string;
          company_address?: string;
          company_address_ar?: string;
          company_authority?: string;
          company_name?: string;
          company_name_ar?: string;
          company_trn?: string;
          company_type?: string;
          currency?: string;
          data_region?: string;
          extra_person_minor?: number;
          id?: boolean;
          included_people?: number;
          intl_currency?: string;
          intl_extra_person_minor?: number;
          intl_price_per_branch_minor?: number;
          licence_expires_on?: string | null;
          licence_number?: string;
          licence_reminded_for?: string | null;
          new_plans_on?: boolean;
          offers_day_on?: boolean;
          papers_until?: string | null;
          pay_link_url?: string | null;
          pay_note?: string | null;
          pilot_free_days?: number;
          pilot_max_salons?: number;
          price_per_branch_minor?: number;
          public_free_days?: number;
          reporting_currency?: string;
          retention_months?: number;
          support_assistant?: boolean;
          support_email?: string;
          support_hours?: string;
          support_phone?: string;
          privacy_updated?: string;
          terms_updated?: string;
          terms_version?: string;
          trial_days?: number;
          vat_registered?: boolean;
          whatsapp_message?: string;
          whatsapp_number?: string;
        };
        Update: {
          bank_account_name?: string | null;
          bank_iban?: string | null;
          bank_name?: string | null;
          bank_swift?: string | null;
          bank_transfer?: boolean;
          billing_enabled?: boolean;
          card_payments?: string;
          company_address?: string;
          company_address_ar?: string;
          company_authority?: string;
          company_name?: string;
          company_name_ar?: string;
          company_trn?: string;
          company_type?: string;
          currency?: string;
          data_region?: string;
          extra_person_minor?: number;
          id?: boolean;
          included_people?: number;
          intl_currency?: string;
          intl_extra_person_minor?: number;
          intl_price_per_branch_minor?: number;
          licence_expires_on?: string | null;
          licence_number?: string;
          licence_reminded_for?: string | null;
          new_plans_on?: boolean;
          offers_day_on?: boolean;
          papers_until?: string | null;
          pay_link_url?: string | null;
          pay_note?: string | null;
          pilot_free_days?: number;
          pilot_max_salons?: number;
          price_per_branch_minor?: number;
          public_free_days?: number;
          reporting_currency?: string;
          retention_months?: number;
          support_assistant?: boolean;
          support_email?: string;
          support_hours?: string;
          support_phone?: string;
          privacy_updated?: string;
          terms_updated?: string;
          terms_version?: string;
          trial_days?: number;
          vat_registered?: boolean;
          whatsapp_message?: string;
          whatsapp_number?: string;
        };
        Relationships: [];
      };
      purchase_bill_lines: {
        Row: {
          bill_id: string;
          description: string;
          id: string;
          item_id: string | null;
          packs: number | null;
          qty: number;
          total_minor: number;
          unit_cost_minor: number;
          unit_price_minor: number | null;
          update_stock: boolean;
          vat_minor: number;
        };
        Insert: {
          bill_id: string;
          description: string;
          id?: string;
          item_id?: string | null;
          packs?: number | null;
          qty: number;
          total_minor: number;
          unit_cost_minor: number;
          unit_price_minor?: number | null;
          update_stock?: boolean;
          vat_minor?: number;
        };
        Update: {
          bill_id?: string;
          description?: string;
          id?: string;
          item_id?: string | null;
          packs?: number | null;
          qty?: number;
          total_minor?: number;
          unit_cost_minor?: number;
          unit_price_minor?: number | null;
          update_stock?: boolean;
          vat_minor?: number;
        };
        Relationships: [
          {
            foreignKeyName: 'purchase_bill_lines_bill_id_fkey';
            columns: ['bill_id'];
            isOneToOne: false;
            referencedRelation: 'purchase_bills';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'purchase_bill_lines_item_id_fkey';
            columns: ['item_id'];
            isOneToOne: false;
            referencedRelation: 'inventory_items';
            referencedColumns: ['id'];
          },
        ];
      };
      purchase_bills: {
        Row: {
          bill_date: string;
          branch_id: string;
          business_id: string;
          client_ref: string | null;
          created_at: string;
          created_by: string | null;
          due_date: string;
          id: string;
          invoice_ref: string | null;
          note: string | null;
          number: number;
          paid_minor: number;
          receipt_path: string | null;
          reverse_reason: string | null;
          reversed_at: string | null;
          reversed_by: string | null;
          status: string;
          supplier_id: string;
          total_minor: number;
          vat_minor: number;
        };
        Insert: {
          bill_date: string;
          branch_id: string;
          business_id: string;
          client_ref?: string | null;
          created_at?: string;
          created_by?: string | null;
          due_date: string;
          id?: string;
          invoice_ref?: string | null;
          note?: string | null;
          number: number;
          paid_minor?: number;
          receipt_path?: string | null;
          reverse_reason?: string | null;
          reversed_at?: string | null;
          reversed_by?: string | null;
          status?: string;
          supplier_id: string;
          total_minor: number;
          vat_minor?: number;
        };
        Update: {
          bill_date?: string;
          branch_id?: string;
          business_id?: string;
          client_ref?: string | null;
          created_at?: string;
          created_by?: string | null;
          due_date?: string;
          id?: string;
          invoice_ref?: string | null;
          note?: string | null;
          number?: number;
          paid_minor?: number;
          receipt_path?: string | null;
          reverse_reason?: string | null;
          reversed_at?: string | null;
          reversed_by?: string | null;
          status?: string;
          supplier_id?: string;
          total_minor?: number;
          vat_minor?: number;
        };
        Relationships: [
          {
            foreignKeyName: 'purchase_bills_branch_id_fkey';
            columns: ['branch_id'];
            isOneToOne: false;
            referencedRelation: 'branches';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'purchase_bills_business_id_fkey';
            columns: ['business_id'];
            isOneToOne: false;
            referencedRelation: 'businesses';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'purchase_bills_created_by_fkey';
            columns: ['created_by'];
            isOneToOne: false;
            referencedRelation: 'members';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'purchase_bills_reversed_by_fkey';
            columns: ['reversed_by'];
            isOneToOne: false;
            referencedRelation: 'members';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'purchase_bills_supplier_id_fkey';
            columns: ['supplier_id'];
            isOneToOne: false;
            referencedRelation: 'suppliers';
            referencedColumns: ['id'];
          },
        ];
      };
      push_deliveries: {
        Row: {
          body: string;
          created_at: string;
          detail: string | null;
          id: string;
          notification_id: string;
          status: string;
          ticket: string | null;
          title: string;
          token: string;
        };
        Insert: {
          body: string;
          created_at?: string;
          detail?: string | null;
          id?: string;
          notification_id: string;
          status: string;
          ticket?: string | null;
          title: string;
          token: string;
        };
        Update: {
          body?: string;
          created_at?: string;
          detail?: string | null;
          id?: string;
          notification_id?: string;
          status?: string;
          ticket?: string | null;
          title?: string;
          token?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'push_deliveries_notification_id_fkey';
            columns: ['notification_id'];
            isOneToOne: false;
            referencedRelation: 'notifications';
            referencedColumns: ['id'];
          },
        ];
      };
      push_tokens: {
        Row: {
          created_at: string;
          last_seen_at: string;
          member_id: string;
          platform: string;
          token: string;
        };
        Insert: {
          created_at?: string;
          last_seen_at?: string;
          member_id: string;
          platform: string;
          token: string;
        };
        Update: {
          created_at?: string;
          last_seen_at?: string;
          member_id?: string;
          platform?: string;
          token?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'push_tokens_member_id_fkey';
            columns: ['member_id'];
            isOneToOne: false;
            referencedRelation: 'members';
            referencedColumns: ['id'];
          },
        ];
      };
      receipt_counters: {
        Row: {
          branch_id: string;
          next_number: number;
          period: string;
          series: string;
        };
        Insert: {
          branch_id: string;
          next_number?: number;
          period: string;
          series: string;
        };
        Update: {
          branch_id?: string;
          next_number?: number;
          period?: string;
          series?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'receipt_counters_branch_id_fkey';
            columns: ['branch_id'];
            isOneToOne: false;
            referencedRelation: 'branches';
            referencedColumns: ['id'];
          },
        ];
      };
      refund_requests: {
        Row: {
          amount_minor: number;
          branch_id: string;
          business_id: string;
          created_at: string;
          handled_by: string | null;
          handled_note: string | null;
          id: string;
          reason: string;
          requested_by: string | null;
          sale_id: string;
          status: string;
        };
        Insert: {
          amount_minor: number;
          branch_id: string;
          business_id: string;
          created_at?: string;
          handled_by?: string | null;
          handled_note?: string | null;
          id?: string;
          reason: string;
          requested_by?: string | null;
          sale_id: string;
          status?: string;
        };
        Update: {
          amount_minor?: number;
          branch_id?: string;
          business_id?: string;
          created_at?: string;
          handled_by?: string | null;
          handled_note?: string | null;
          id?: string;
          reason?: string;
          requested_by?: string | null;
          sale_id?: string;
          status?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'refund_requests_branch_id_fkey';
            columns: ['branch_id'];
            isOneToOne: false;
            referencedRelation: 'branches';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'refund_requests_business_id_fkey';
            columns: ['business_id'];
            isOneToOne: false;
            referencedRelation: 'businesses';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'refund_requests_handled_by_fkey';
            columns: ['handled_by'];
            isOneToOne: false;
            referencedRelation: 'members';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'refund_requests_requested_by_fkey';
            columns: ['requested_by'];
            isOneToOne: false;
            referencedRelation: 'members';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'refund_requests_sale_id_fkey';
            columns: ['sale_id'];
            isOneToOne: false;
            referencedRelation: 'sales';
            referencedColumns: ['id'];
          },
        ];
      };
      refunds: {
        Row: {
          amount_minor: number;
          branch_id: string;
          business_date: string;
          business_id: string;
          created_at: string;
          created_by: string | null;
          credit_note_no: string | null;
          customer_package_id: string | null;
          id: string;
          idempotency_key: string | null;
          membership_period_id: string | null;
          method: Database['public']['Enums']['payment_method'];
          reason: string;
          restock: boolean;
          sale_id: string;
          tax_snapshot: Json | null;
          tip_bather_minor: number;
          tip_minor: number;
        };
        Insert: {
          amount_minor: number;
          branch_id: string;
          business_date: string;
          business_id: string;
          created_at?: string;
          created_by?: string | null;
          credit_note_no?: string | null;
          customer_package_id?: string | null;
          id?: string;
          idempotency_key?: string | null;
          membership_period_id?: string | null;
          method: Database['public']['Enums']['payment_method'];
          reason: string;
          restock?: boolean;
          sale_id: string;
          tax_snapshot?: Json | null;
          tip_bather_minor?: number;
          tip_minor?: number;
        };
        Update: {
          amount_minor?: number;
          branch_id?: string;
          business_date?: string;
          business_id?: string;
          created_at?: string;
          created_by?: string | null;
          credit_note_no?: string | null;
          customer_package_id?: string | null;
          id?: string;
          idempotency_key?: string | null;
          membership_period_id?: string | null;
          method?: Database['public']['Enums']['payment_method'];
          reason?: string;
          restock?: boolean;
          sale_id?: string;
          tax_snapshot?: Json | null;
          tip_bather_minor?: number;
          tip_minor?: number;
        };
        Relationships: [
          {
            foreignKeyName: 'refunds_branch_id_fkey';
            columns: ['branch_id'];
            isOneToOne: false;
            referencedRelation: 'branches';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'refunds_business_id_fkey';
            columns: ['business_id'];
            isOneToOne: false;
            referencedRelation: 'businesses';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'refunds_created_by_fkey';
            columns: ['created_by'];
            isOneToOne: false;
            referencedRelation: 'members';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'refunds_customer_package_id_fkey';
            columns: ['customer_package_id'];
            isOneToOne: false;
            referencedRelation: 'customer_packages';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'refunds_membership_period_id_fkey';
            columns: ['membership_period_id'];
            isOneToOne: false;
            referencedRelation: 'membership_periods';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'refunds_sale_id_fkey';
            columns: ['sale_id'];
            isOneToOne: false;
            referencedRelation: 'sales';
            referencedColumns: ['id'];
          },
        ];
      };
      report_cards: {
        Row: {
          appointment_id: string;
          branch_id: string;
          business_id: string;
          created_at: string;
          created_by: string | null;
          link_ends_at: string;
          next_on: string | null;
          note: string | null;
          token: string;
          updated_at: string;
        };
        Insert: {
          appointment_id: string;
          branch_id: string;
          business_id: string;
          created_at?: string;
          created_by?: string | null;
          link_ends_at?: string;
          next_on?: string | null;
          note?: string | null;
          token?: string;
          updated_at?: string;
        };
        Update: {
          appointment_id?: string;
          branch_id?: string;
          business_id?: string;
          created_at?: string;
          created_by?: string | null;
          link_ends_at?: string;
          next_on?: string | null;
          note?: string | null;
          token?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'report_cards_appointment_id_fkey';
            columns: ['appointment_id'];
            isOneToOne: true;
            referencedRelation: 'appointment_blocks';
            referencedColumns: ['appointment_id'];
          },
          {
            foreignKeyName: 'report_cards_appointment_id_fkey';
            columns: ['appointment_id'];
            isOneToOne: true;
            referencedRelation: 'appointments';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'report_cards_branch_id_fkey';
            columns: ['branch_id'];
            isOneToOne: false;
            referencedRelation: 'branches';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'report_cards_business_id_fkey';
            columns: ['business_id'];
            isOneToOne: false;
            referencedRelation: 'businesses';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'report_cards_created_by_fkey';
            columns: ['created_by'];
            isOneToOne: false;
            referencedRelation: 'members';
            referencedColumns: ['id'];
          },
        ];
      };
      role_capabilities: {
        Row: {
          capability: string;
          level: string;
          role: Database['public']['Enums']['member_role'];
        };
        Insert: {
          capability: string;
          level?: string;
          role: Database['public']['Enums']['member_role'];
        };
        Update: {
          capability?: string;
          level?: string;
          role?: Database['public']['Enums']['member_role'];
        };
        Relationships: [];
      };
      rooms: {
        Row: {
          active: boolean;
          branch_id: string;
          business_id: string;
          id: string;
          kind: string;
          name: string;
        };
        Insert: {
          active?: boolean;
          branch_id: string;
          business_id: string;
          id?: string;
          kind?: string;
          name: string;
        };
        Update: {
          active?: boolean;
          branch_id?: string;
          business_id?: string;
          id?: string;
          kind?: string;
          name?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'rooms_branch_id_fkey';
            columns: ['branch_id'];
            isOneToOne: false;
            referencedRelation: 'branches';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'rooms_business_id_fkey';
            columns: ['business_id'];
            isOneToOne: false;
            referencedRelation: 'businesses';
            referencedColumns: ['id'];
          },
        ];
      };
      rosters: {
        Row: {
          business_id: string;
          employee_id: string;
          end_time: string;
          start_time: string;
          weekday: number;
        };
        Insert: {
          business_id: string;
          employee_id: string;
          end_time: string;
          start_time: string;
          weekday: number;
        };
        Update: {
          business_id?: string;
          employee_id?: string;
          end_time?: string;
          start_time?: string;
          weekday?: number;
        };
        Relationships: [
          {
            foreignKeyName: 'rosters_business_id_fkey';
            columns: ['business_id'];
            isOneToOne: false;
            referencedRelation: 'businesses';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'rosters_employee_id_fkey';
            columns: ['employee_id'];
            isOneToOne: false;
            referencedRelation: 'employees';
            referencedColumns: ['id'];
          },
        ];
      };
      sale_counters: {
        Row: {
          branch_id: string;
          next_number: number;
        };
        Insert: {
          branch_id: string;
          next_number?: number;
        };
        Update: {
          branch_id?: string;
          next_number?: number;
        };
        Relationships: [
          {
            foreignKeyName: 'sale_counters_branch_id_fkey';
            columns: ['branch_id'];
            isOneToOne: true;
            referencedRelation: 'branches';
            referencedColumns: ['id'];
          },
        ];
      };
      sale_line_shares: {
        Row: {
          business_id: string;
          commission_bps: number;
          commission_minor: number;
          created_at: string;
          employee_id: string;
          net_minor: number;
          sale_line_id: string;
          share_bps: number;
          value_minor: number | null;
          vat_minor: number;
        };
        Insert: {
          business_id: string;
          commission_bps?: number;
          commission_minor?: number;
          created_at?: string;
          employee_id: string;
          net_minor: number;
          sale_line_id: string;
          share_bps: number;
          value_minor?: number | null;
          vat_minor: number;
        };
        Update: {
          business_id?: string;
          commission_bps?: number;
          commission_minor?: number;
          created_at?: string;
          employee_id?: string;
          net_minor?: number;
          sale_line_id?: string;
          share_bps?: number;
          value_minor?: number | null;
          vat_minor?: number;
        };
        Relationships: [
          {
            foreignKeyName: 'sale_line_shares_business_id_fkey';
            columns: ['business_id'];
            isOneToOne: false;
            referencedRelation: 'businesses';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'sale_line_shares_employee_id_fkey';
            columns: ['employee_id'];
            isOneToOne: false;
            referencedRelation: 'employees';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'sale_line_shares_sale_line_id_fkey';
            columns: ['sale_line_id'];
            isOneToOne: true;
            referencedRelation: 'sale_lines';
            referencedColumns: ['id'];
          },
        ];
      };
      sale_lines: {
        Row: {
          benefit: string | null;
          commission_bps: number;
          commission_minor: number;
          customer_membership_id: string | null;
          customer_package_id: string | null;
          customer_package_item_id: string | null;
          discount_minor: number;
          employee_id: string | null;
          gift_card_id: string | null;
          id: string;
          item_code: string | null;
          item_id: string | null;
          kind: Database['public']['Enums']['sale_line_kind'];
          membership_period_id: string | null;
          name_snapshot: string;
          net_minor: number;
          option_id: string | null;
          option_of: string | null;
          pet_id: string | null;
          qty: number;
          return_reason: string | null;
          returned_by: string | null;
          returned_on: string | null;
          sale_id: string;
          service_id: string | null;
          stamps_earned: number;
          tax_category: string | null;
          tax_codes: Json | null;
          unit_price_minor: number;
          value_minor: number | null;
          vat_minor: number;
        };
        Insert: {
          benefit?: string | null;
          commission_bps?: number;
          commission_minor?: number;
          customer_membership_id?: string | null;
          customer_package_id?: string | null;
          customer_package_item_id?: string | null;
          discount_minor?: number;
          employee_id?: string | null;
          gift_card_id?: string | null;
          id?: string;
          item_code?: string | null;
          item_id?: string | null;
          kind: Database['public']['Enums']['sale_line_kind'];
          membership_period_id?: string | null;
          name_snapshot: string;
          net_minor: number;
          option_id?: string | null;
          option_of?: string | null;
          pet_id?: string | null;
          qty: number;
          return_reason?: string | null;
          returned_by?: string | null;
          returned_on?: string | null;
          sale_id: string;
          service_id?: string | null;
          stamps_earned?: number;
          tax_category?: string | null;
          tax_codes?: Json | null;
          unit_price_minor: number;
          value_minor?: number | null;
          vat_minor?: number;
        };
        Update: {
          benefit?: string | null;
          commission_bps?: number;
          commission_minor?: number;
          customer_membership_id?: string | null;
          customer_package_id?: string | null;
          customer_package_item_id?: string | null;
          discount_minor?: number;
          employee_id?: string | null;
          gift_card_id?: string | null;
          id?: string;
          item_code?: string | null;
          item_id?: string | null;
          kind?: Database['public']['Enums']['sale_line_kind'];
          membership_period_id?: string | null;
          name_snapshot?: string;
          net_minor?: number;
          option_id?: string | null;
          option_of?: string | null;
          pet_id?: string | null;
          qty?: number;
          return_reason?: string | null;
          returned_by?: string | null;
          returned_on?: string | null;
          sale_id?: string;
          service_id?: string | null;
          stamps_earned?: number;
          tax_category?: string | null;
          tax_codes?: Json | null;
          unit_price_minor?: number;
          value_minor?: number | null;
          vat_minor?: number;
        };
        Relationships: [
          {
            foreignKeyName: 'sale_lines_customer_membership_id_fkey';
            columns: ['customer_membership_id'];
            isOneToOne: false;
            referencedRelation: 'customer_memberships';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'sale_lines_customer_package_id_fkey';
            columns: ['customer_package_id'];
            isOneToOne: false;
            referencedRelation: 'customer_packages';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'sale_lines_customer_package_item_id_fkey';
            columns: ['customer_package_item_id'];
            isOneToOne: false;
            referencedRelation: 'customer_package_items';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'sale_lines_employee_id_fkey';
            columns: ['employee_id'];
            isOneToOne: false;
            referencedRelation: 'employees';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'sale_lines_gift_card_id_fkey';
            columns: ['gift_card_id'];
            isOneToOne: false;
            referencedRelation: 'gift_cards';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'sale_lines_item_id_fkey';
            columns: ['item_id'];
            isOneToOne: false;
            referencedRelation: 'inventory_items';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'sale_lines_membership_period_id_fkey';
            columns: ['membership_period_id'];
            isOneToOne: false;
            referencedRelation: 'membership_periods';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'sale_lines_pet_id_fkey';
            columns: ['pet_id'];
            isOneToOne: false;
            referencedRelation: 'pets';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'sale_lines_returned_by_fkey';
            columns: ['returned_by'];
            isOneToOne: false;
            referencedRelation: 'members';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'sale_lines_sale_id_fkey';
            columns: ['sale_id'];
            isOneToOne: false;
            referencedRelation: 'sales';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'sale_lines_service_id_fkey';
            columns: ['service_id'];
            isOneToOne: false;
            referencedRelation: 'services';
            referencedColumns: ['id'];
          },
        ];
      };
      sale_payments: {
        Row: {
          amount_minor: number;
          id: string;
          method: Database['public']['Enums']['payment_method'];
          sale_id: string;
        };
        Insert: {
          amount_minor: number;
          id?: string;
          method: Database['public']['Enums']['payment_method'];
          sale_id: string;
        };
        Update: {
          amount_minor?: number;
          id?: string;
          method?: Database['public']['Enums']['payment_method'];
          sale_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'sale_payments_sale_id_fkey';
            columns: ['sale_id'];
            isOneToOne: false;
            referencedRelation: 'sales';
            referencedColumns: ['id'];
          },
        ];
      };
      sales: {
        Row: {
          appointment_id: string | null;
          branch_id: string;
          business_date: string;
          business_id: string;
          cash_rounding_minor: number;
          client_ref: string | null;
          created_at: string;
          created_by: string | null;
          customer_id: string | null;
          customer_name: string | null;
          deposit_applied_minor: number;
          discount_minor: number;
          employee_id: string | null;
          fiscal_connector: string;
          fiscal_ids: Json | null;
          fiscal_qr: string | null;
          fiscal_response: Json | null;
          fiscal_status: string | null;
          gift_card_id: string | null;
          gift_card_minor: number;
          id: string;
          note: string | null;
          number: number;
          receipt_no: string | null;
          receipt_token: string;
          refunded_minor: number;
          review_checked_at: string | null;
          review_link: string | null;
          status: Database['public']['Enums']['sale_status'];
          subtotal_minor: number;
          tax_inclusive: boolean;
          tax_rate_bps: number;
          tax_snapshot: Json | null;
          tax2_minor: number;
          tax2_name: string | null;
          tax2_rate_bps: number;
          tip_bather_id: string | null;
          tip_bather_minor: number;
          tip_employee_id: string | null;
          tip_given_at: string | null;
          tip_minor: number;
          total_minor: number;
          vat_minor: number;
          vat_mode: Database['public']['Enums']['vat_mode'];
        };
        Insert: {
          appointment_id?: string | null;
          branch_id: string;
          business_date: string;
          business_id: string;
          cash_rounding_minor?: number;
          client_ref?: string | null;
          created_at?: string;
          created_by?: string | null;
          customer_id?: string | null;
          customer_name?: string | null;
          deposit_applied_minor?: number;
          discount_minor?: number;
          employee_id?: string | null;
          fiscal_connector?: string;
          fiscal_ids?: Json | null;
          fiscal_qr?: string | null;
          fiscal_response?: Json | null;
          fiscal_status?: string | null;
          gift_card_id?: string | null;
          gift_card_minor?: number;
          id?: string;
          note?: string | null;
          number: number;
          receipt_no?: string | null;
          receipt_token?: string;
          refunded_minor?: number;
          review_checked_at?: string | null;
          review_link?: string | null;
          status?: Database['public']['Enums']['sale_status'];
          subtotal_minor: number;
          tax_inclusive?: boolean;
          tax_rate_bps?: number;
          tax_snapshot?: Json | null;
          tax2_minor?: number;
          tax2_name?: string | null;
          tax2_rate_bps?: number;
          tip_bather_id?: string | null;
          tip_bather_minor?: number;
          tip_employee_id?: string | null;
          tip_given_at?: string | null;
          tip_minor?: number;
          total_minor: number;
          vat_minor?: number;
          vat_mode: Database['public']['Enums']['vat_mode'];
        };
        Update: {
          appointment_id?: string | null;
          branch_id?: string;
          business_date?: string;
          business_id?: string;
          cash_rounding_minor?: number;
          client_ref?: string | null;
          created_at?: string;
          created_by?: string | null;
          customer_id?: string | null;
          customer_name?: string | null;
          deposit_applied_minor?: number;
          discount_minor?: number;
          employee_id?: string | null;
          fiscal_connector?: string;
          fiscal_ids?: Json | null;
          fiscal_qr?: string | null;
          fiscal_response?: Json | null;
          fiscal_status?: string | null;
          gift_card_id?: string | null;
          gift_card_minor?: number;
          id?: string;
          note?: string | null;
          number?: number;
          receipt_no?: string | null;
          receipt_token?: string;
          refunded_minor?: number;
          review_checked_at?: string | null;
          review_link?: string | null;
          status?: Database['public']['Enums']['sale_status'];
          subtotal_minor?: number;
          tax_inclusive?: boolean;
          tax_rate_bps?: number;
          tax_snapshot?: Json | null;
          tax2_minor?: number;
          tax2_name?: string | null;
          tax2_rate_bps?: number;
          tip_bather_id?: string | null;
          tip_bather_minor?: number;
          tip_employee_id?: string | null;
          tip_given_at?: string | null;
          tip_minor?: number;
          total_minor?: number;
          vat_minor?: number;
          vat_mode?: Database['public']['Enums']['vat_mode'];
        };
        Relationships: [
          {
            foreignKeyName: 'sales_appointment_id_fkey';
            columns: ['appointment_id'];
            isOneToOne: false;
            referencedRelation: 'appointment_blocks';
            referencedColumns: ['appointment_id'];
          },
          {
            foreignKeyName: 'sales_appointment_id_fkey';
            columns: ['appointment_id'];
            isOneToOne: false;
            referencedRelation: 'appointments';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'sales_branch_id_fkey';
            columns: ['branch_id'];
            isOneToOne: false;
            referencedRelation: 'branches';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'sales_business_id_fkey';
            columns: ['business_id'];
            isOneToOne: false;
            referencedRelation: 'businesses';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'sales_created_by_fkey';
            columns: ['created_by'];
            isOneToOne: false;
            referencedRelation: 'members';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'sales_customer_id_fkey';
            columns: ['customer_id'];
            isOneToOne: false;
            referencedRelation: 'customers';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'sales_employee_id_fkey';
            columns: ['employee_id'];
            isOneToOne: false;
            referencedRelation: 'employees';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'sales_gift_card_id_fkey';
            columns: ['gift_card_id'];
            isOneToOne: false;
            referencedRelation: 'gift_cards';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'sales_tip_bather_id_fkey';
            columns: ['tip_bather_id'];
            isOneToOne: false;
            referencedRelation: 'employees';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'sales_tip_employee_id_fkey';
            columns: ['tip_employee_id'];
            isOneToOne: false;
            referencedRelation: 'employees';
            referencedColumns: ['id'];
          },
        ];
      };
      sales_tax_rates: {
        Row: {
          applies_to: string[];
          country_code: string;
          created_at: string;
          created_by: string | null;
          id: string;
          label: NonNullable<Json>;
          ledger: string;
          needs_confirmation: boolean;
          note: string | null;
          office: string | null;
          rate: number | null;
          rate_source: string;
          region_code: string | null;
          source_url: string | null;
          tax_code: string;
          valid_from: string;
          valid_to: string | null;
        };
        Insert: {
          applies_to: string[];
          country_code: string;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          label: NonNullable<Json>;
          ledger?: string;
          needs_confirmation?: boolean;
          note?: string | null;
          office?: string | null;
          rate?: number | null;
          rate_source?: string;
          region_code?: string | null;
          source_url?: string | null;
          tax_code: string;
          valid_from: string;
          valid_to?: string | null;
        };
        Update: {
          applies_to?: string[];
          country_code?: string;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          label?: NonNullable<Json>;
          ledger?: string;
          needs_confirmation?: boolean;
          note?: string | null;
          office?: string | null;
          rate?: number | null;
          rate_source?: string;
          region_code?: string | null;
          source_url?: string | null;
          tax_code?: string;
          valid_from?: string;
          valid_to?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'sales_tax_rates_country_code_fkey';
            columns: ['country_code'];
            isOneToOne: false;
            referencedRelation: 'tax_country_profiles';
            referencedColumns: ['country_code'];
          },
          {
            foreignKeyName: 'sales_tax_rates_country_code_region_code_fkey';
            columns: ['country_code', 'region_code'];
            isOneToOne: false;
            referencedRelation: 'tax_regions';
            referencedColumns: ['country_code', 'region_code'];
          },
        ];
      };
      salon_deletions: {
        Row: {
          business_id: string | null;
          claimed_at: string | null;
          code: string;
          created_at: string;
          created_by: string | null;
          delete_after: string;
          ended_at: string | null;
          id: string;
          outcome: string | null;
          reason: string | null;
          source: string;
        };
        Insert: {
          business_id?: string | null;
          claimed_at?: string | null;
          code: string;
          created_at?: string;
          created_by?: string | null;
          delete_after: string;
          ended_at?: string | null;
          id?: string;
          outcome?: string | null;
          reason?: string | null;
          source?: string;
        };
        Update: {
          business_id?: string | null;
          claimed_at?: string | null;
          code?: string;
          created_at?: string;
          created_by?: string | null;
          delete_after?: string;
          ended_at?: string | null;
          id?: string;
          outcome?: string | null;
          reason?: string | null;
          source?: string;
        };
        Relationships: [];
      };
      service_areas: {
        Row: {
          active: boolean;
          branch_id: string;
          business_id: string;
          created_at: string;
          fee_kind: string;
          fee_minor: number;
          id: string;
          min_order_minor: number;
          name: string;
          points: Json | null;
          radius_m: number | null;
          shape: string;
        };
        Insert: {
          active?: boolean;
          branch_id: string;
          business_id: string;
          created_at?: string;
          fee_kind: string;
          fee_minor: number;
          id?: string;
          min_order_minor?: number;
          name: string;
          points?: Json | null;
          radius_m?: number | null;
          shape: string;
        };
        Update: {
          active?: boolean;
          branch_id?: string;
          business_id?: string;
          created_at?: string;
          fee_kind?: string;
          fee_minor?: number;
          id?: string;
          min_order_minor?: number;
          name?: string;
          points?: Json | null;
          radius_m?: number | null;
          shape?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'service_areas_branch_id_fkey';
            columns: ['branch_id'];
            isOneToOne: false;
            referencedRelation: 'branches';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'service_areas_business_id_fkey';
            columns: ['business_id'];
            isOneToOne: false;
            referencedRelation: 'businesses';
            referencedColumns: ['id'];
          },
        ];
      };
      service_categories: {
        Row: {
          archived: boolean;
          business_id: string;
          created_at: string;
          icon: string;
          id: string;
          name: string;
          sort: number;
          translations: NonNullable<Json>;
        };
        Insert: {
          archived?: boolean;
          business_id: string;
          created_at?: string;
          icon?: string;
          id?: string;
          name: string;
          sort?: number;
          translations?: NonNullable<Json>;
        };
        Update: {
          archived?: boolean;
          business_id?: string;
          created_at?: string;
          icon?: string;
          id?: string;
          name?: string;
          sort?: number;
          translations?: NonNullable<Json>;
        };
        Relationships: [
          {
            foreignKeyName: 'service_categories_business_id_fkey';
            columns: ['business_id'];
            isOneToOne: false;
            referencedRelation: 'businesses';
            referencedColumns: ['id'];
          },
        ];
      };
      service_coat_extras: {
        Row: {
          business_id: string;
          coat: string;
          extra_min: number;
          extra_minor: number;
          service_id: string;
        };
        Insert: {
          business_id: string;
          coat: string;
          extra_min?: number;
          extra_minor?: number;
          service_id: string;
        };
        Update: {
          business_id?: string;
          coat?: string;
          extra_min?: number;
          extra_minor?: number;
          service_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'service_coat_extras_business_id_fkey';
            columns: ['business_id'];
            isOneToOne: false;
            referencedRelation: 'businesses';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'service_coat_extras_service_id_fkey';
            columns: ['service_id'];
            isOneToOne: false;
            referencedRelation: 'services';
            referencedColumns: ['id'];
          },
        ];
      };
      service_option_groups: {
        Row: {
          business_id: string;
          created_at: string;
          id: string;
          name: string;
          pick: string;
          required: boolean;
          service_id: string;
          sort: number;
        };
        Insert: {
          business_id: string;
          created_at?: string;
          id?: string;
          name: string;
          pick: string;
          required?: boolean;
          service_id: string;
          sort?: number;
        };
        Update: {
          business_id?: string;
          created_at?: string;
          id?: string;
          name?: string;
          pick?: string;
          required?: boolean;
          service_id?: string;
          sort?: number;
        };
        Relationships: [
          {
            foreignKeyName: 'service_option_groups_business_id_fkey';
            columns: ['business_id'];
            isOneToOne: false;
            referencedRelation: 'businesses';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'service_option_groups_service_id_fkey';
            columns: ['service_id'];
            isOneToOne: false;
            referencedRelation: 'services';
            referencedColumns: ['id'];
          },
        ];
      };
      service_options: {
        Row: {
          active: boolean;
          business_id: string;
          created_at: string;
          group_id: string;
          id: string;
          minutes: number;
          name: string;
          price_minor: number;
          sort: number;
        };
        Insert: {
          active?: boolean;
          business_id: string;
          created_at?: string;
          group_id: string;
          id?: string;
          minutes?: number;
          name: string;
          price_minor?: number;
          sort?: number;
        };
        Update: {
          active?: boolean;
          business_id?: string;
          created_at?: string;
          group_id?: string;
          id?: string;
          minutes?: number;
          name?: string;
          price_minor?: number;
          sort?: number;
        };
        Relationships: [
          {
            foreignKeyName: 'service_options_business_id_fkey';
            columns: ['business_id'];
            isOneToOne: false;
            referencedRelation: 'businesses';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'service_options_group_id_fkey';
            columns: ['group_id'];
            isOneToOne: false;
            referencedRelation: 'service_option_groups';
            referencedColumns: ['id'];
          },
        ];
      };
      service_recipe_items: {
        Row: {
          item_id: string;
          qty: number;
          service_id: string;
        };
        Insert: {
          item_id: string;
          qty: number;
          service_id: string;
        };
        Update: {
          item_id?: string;
          qty?: number;
          service_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'service_recipe_items_item_id_fkey';
            columns: ['item_id'];
            isOneToOne: false;
            referencedRelation: 'inventory_items';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'service_recipe_items_service_id_fkey';
            columns: ['service_id'];
            isOneToOne: false;
            referencedRelation: 'services';
            referencedColumns: ['id'];
          },
        ];
      };
      service_size_prices: {
        Row: {
          business_id: string;
          duration_min: number;
          home_duration_min: number | null;
          home_price_minor: number | null;
          price_minor: number;
          service_id: string;
          size: string;
        };
        Insert: {
          business_id: string;
          duration_min: number;
          home_duration_min?: number | null;
          home_price_minor?: number | null;
          price_minor: number;
          service_id: string;
          size: string;
        };
        Update: {
          business_id?: string;
          duration_min?: number;
          home_duration_min?: number | null;
          home_price_minor?: number | null;
          price_minor?: number;
          service_id?: string;
          size?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'service_size_prices_business_id_fkey';
            columns: ['business_id'];
            isOneToOne: false;
            referencedRelation: 'businesses';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'service_size_prices_service_id_fkey';
            columns: ['service_id'];
            isOneToOne: false;
            referencedRelation: 'services';
            referencedColumns: ['id'];
          },
        ];
      };
      service_staff_prices: {
        Row: {
          business_id: string;
          duration_min: number | null;
          employee_id: string;
          price_minor: number | null;
          service_id: string;
        };
        Insert: {
          business_id: string;
          duration_min?: number | null;
          employee_id: string;
          price_minor?: number | null;
          service_id: string;
        };
        Update: {
          business_id?: string;
          duration_min?: number | null;
          employee_id?: string;
          price_minor?: number | null;
          service_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'service_staff_prices_business_id_fkey';
            columns: ['business_id'];
            isOneToOne: false;
            referencedRelation: 'businesses';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'service_staff_prices_employee_id_fkey';
            columns: ['employee_id'];
            isOneToOne: false;
            referencedRelation: 'employees';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'service_staff_prices_service_id_fkey';
            columns: ['service_id'];
            isOneToOne: false;
            referencedRelation: 'services';
            referencedColumns: ['id'];
          },
        ];
      };
      services: {
        Row: {
          bath_price_bps: number | null;
          bath_time_bps: number | null;
          buffer_min: number;
          business_id: string;
          category_id: string;
          created_at: string;
          duration_min: number | null;
          for_pets: boolean;
          free_after_min: number | null;
          free_min: number | null;
          free_online: boolean;
          home_duration_min: number | null;
          home_price_minor: number | null;
          id: string;
          name: string;
          place: string;
          price_minor: number;
          requires_patch_test: boolean;
          requires_room: boolean;
          sac_code: string | null;
          status: string;
          tax_category: string;
          translations: NonNullable<Json>;
        };
        Insert: {
          bath_price_bps?: number | null;
          bath_time_bps?: number | null;
          buffer_min?: number;
          business_id: string;
          category_id: string;
          created_at?: string;
          duration_min?: number | null;
          for_pets?: boolean;
          free_after_min?: number | null;
          free_min?: number | null;
          free_online?: boolean;
          home_duration_min?: number | null;
          home_price_minor?: number | null;
          id?: string;
          name: string;
          place?: string;
          price_minor: number;
          requires_patch_test?: boolean;
          requires_room?: boolean;
          sac_code?: string | null;
          status?: string;
          tax_category: string;
          translations?: NonNullable<Json>;
        };
        Update: {
          bath_price_bps?: number | null;
          bath_time_bps?: number | null;
          buffer_min?: number;
          business_id?: string;
          category_id?: string;
          created_at?: string;
          duration_min?: number | null;
          for_pets?: boolean;
          free_after_min?: number | null;
          free_min?: number | null;
          free_online?: boolean;
          home_duration_min?: number | null;
          home_price_minor?: number | null;
          id?: string;
          name?: string;
          place?: string;
          price_minor?: number;
          requires_patch_test?: boolean;
          requires_room?: boolean;
          sac_code?: string | null;
          status?: string;
          tax_category?: string;
          translations?: NonNullable<Json>;
        };
        Relationships: [
          {
            foreignKeyName: 'services_business_id_fkey';
            columns: ['business_id'];
            isOneToOne: false;
            referencedRelation: 'businesses';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'services_category_id_fkey';
            columns: ['category_id'];
            isOneToOne: false;
            referencedRelation: 'service_categories';
            referencedColumns: ['id'];
          },
        ];
      };
      special_hours: {
        Row: {
          branch_id: string;
          business_id: string;
          created_at: string;
          created_by: string | null;
          day_end_min: number;
          estimated: boolean;
          friday_hours: Json | null;
          from_date: string;
          group_id: string;
          holiday: string | null;
          hours: Json | null;
          id: string;
          kind: string;
          name: string | null;
          names: Json | null;
          removed_at: string | null;
          repeat_until: string | null;
          repeats: boolean;
          to_date: string;
          updated_at: string;
        };
        Insert: {
          branch_id: string;
          business_id: string;
          created_at?: string;
          created_by?: string | null;
          day_end_min?: number;
          estimated?: boolean;
          friday_hours?: Json | null;
          from_date: string;
          group_id: string;
          holiday?: string | null;
          hours?: Json | null;
          id?: string;
          kind: string;
          name?: string | null;
          names?: Json | null;
          removed_at?: string | null;
          repeat_until?: string | null;
          repeats?: boolean;
          to_date: string;
          updated_at?: string;
        };
        Update: {
          branch_id?: string;
          business_id?: string;
          created_at?: string;
          created_by?: string | null;
          day_end_min?: number;
          estimated?: boolean;
          friday_hours?: Json | null;
          from_date?: string;
          group_id?: string;
          holiday?: string | null;
          hours?: Json | null;
          id?: string;
          kind?: string;
          name?: string | null;
          names?: Json | null;
          removed_at?: string | null;
          repeat_until?: string | null;
          repeats?: boolean;
          to_date?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'special_hours_branch_id_fkey';
            columns: ['branch_id'];
            isOneToOne: false;
            referencedRelation: 'branches';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'special_hours_business_id_fkey';
            columns: ['business_id'];
            isOneToOne: false;
            referencedRelation: 'businesses';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'special_hours_created_by_fkey';
            columns: ['created_by'];
            isOneToOne: false;
            referencedRelation: 'members';
            referencedColumns: ['id'];
          },
        ];
      };
      special_hours_staff: {
        Row: {
          business_id: string;
          employee_id: string;
          hours: Json | null;
          special_id: string;
        };
        Insert: {
          business_id: string;
          employee_id: string;
          hours?: Json | null;
          special_id: string;
        };
        Update: {
          business_id?: string;
          employee_id?: string;
          hours?: Json | null;
          special_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'special_hours_staff_business_id_fkey';
            columns: ['business_id'];
            isOneToOne: false;
            referencedRelation: 'businesses';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'special_hours_staff_employee_id_fkey';
            columns: ['employee_id'];
            isOneToOne: false;
            referencedRelation: 'employees';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'special_hours_staff_special_id_fkey';
            columns: ['special_id'];
            isOneToOne: false;
            referencedRelation: 'special_hours';
            referencedColumns: ['id'];
          },
        ];
      };
      stock_counts: {
        Row: {
          branch_id: string;
          business_date: string;
          business_id: string;
          client_ref: string | null;
          created_at: string;
          created_by: string | null;
          id: string;
          items_changed: number;
          items_counted: number;
          note: string | null;
          value_change_minor: number;
        };
        Insert: {
          branch_id: string;
          business_date: string;
          business_id: string;
          client_ref?: string | null;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          items_changed: number;
          items_counted: number;
          note?: string | null;
          value_change_minor: number;
        };
        Update: {
          branch_id?: string;
          business_date?: string;
          business_id?: string;
          client_ref?: string | null;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          items_changed?: number;
          items_counted?: number;
          note?: string | null;
          value_change_minor?: number;
        };
        Relationships: [
          {
            foreignKeyName: 'stock_counts_branch_id_fkey';
            columns: ['branch_id'];
            isOneToOne: false;
            referencedRelation: 'branches';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'stock_counts_business_id_fkey';
            columns: ['business_id'];
            isOneToOne: false;
            referencedRelation: 'businesses';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'stock_counts_created_by_fkey';
            columns: ['created_by'];
            isOneToOne: false;
            referencedRelation: 'members';
            referencedColumns: ['id'];
          },
        ];
      };
      stock_levels: {
        Row: {
          branch_id: string;
          item_id: string;
          qty: number;
        };
        Insert: {
          branch_id: string;
          item_id: string;
          qty?: number;
        };
        Update: {
          branch_id?: string;
          item_id?: string;
          qty?: number;
        };
        Relationships: [
          {
            foreignKeyName: 'stock_levels_branch_id_fkey';
            columns: ['branch_id'];
            isOneToOne: false;
            referencedRelation: 'branches';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'stock_levels_item_id_fkey';
            columns: ['item_id'];
            isOneToOne: false;
            referencedRelation: 'inventory_items';
            referencedColumns: ['id'];
          },
        ];
      };
      stock_movements: {
        Row: {
          branch_id: string;
          business_id: string;
          client_ref: string | null;
          created_at: string;
          created_by: string | null;
          id: string;
          item_id: string;
          note: string | null;
          qty_delta: number;
          reason: Database['public']['Enums']['stock_reason'];
          ref_id: string | null;
          ref_type: string | null;
          unit_cost_minor: number;
        };
        Insert: {
          branch_id: string;
          business_id: string;
          client_ref?: string | null;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          item_id: string;
          note?: string | null;
          qty_delta: number;
          reason: Database['public']['Enums']['stock_reason'];
          ref_id?: string | null;
          ref_type?: string | null;
          unit_cost_minor?: number;
        };
        Update: {
          branch_id?: string;
          business_id?: string;
          client_ref?: string | null;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          item_id?: string;
          note?: string | null;
          qty_delta?: number;
          reason?: Database['public']['Enums']['stock_reason'];
          ref_id?: string | null;
          ref_type?: string | null;
          unit_cost_minor?: number;
        };
        Relationships: [
          {
            foreignKeyName: 'stock_movements_branch_id_fkey';
            columns: ['branch_id'];
            isOneToOne: false;
            referencedRelation: 'branches';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'stock_movements_business_id_fkey';
            columns: ['business_id'];
            isOneToOne: false;
            referencedRelation: 'businesses';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'stock_movements_created_by_fkey';
            columns: ['created_by'];
            isOneToOne: false;
            referencedRelation: 'members';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'stock_movements_item_id_fkey';
            columns: ['item_id'];
            isOneToOne: false;
            referencedRelation: 'inventory_items';
            referencedColumns: ['id'];
          },
        ];
      };
      stylist_cash: {
        Row: {
          amount_minor: number;
          branch_id: string;
          business_date: string;
          business_id: string;
          created_at: string;
          employee_id: string;
          handed_in_on: string | null;
          handed_in_to: string | null;
          id: string;
          sale_id: string;
        };
        Insert: {
          amount_minor: number;
          branch_id: string;
          business_date: string;
          business_id: string;
          created_at?: string;
          employee_id: string;
          handed_in_on?: string | null;
          handed_in_to?: string | null;
          id?: string;
          sale_id: string;
        };
        Update: {
          amount_minor?: number;
          branch_id?: string;
          business_date?: string;
          business_id?: string;
          created_at?: string;
          employee_id?: string;
          handed_in_on?: string | null;
          handed_in_to?: string | null;
          id?: string;
          sale_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'stylist_cash_branch_id_fkey';
            columns: ['branch_id'];
            isOneToOne: false;
            referencedRelation: 'branches';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'stylist_cash_business_id_fkey';
            columns: ['business_id'];
            isOneToOne: false;
            referencedRelation: 'businesses';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'stylist_cash_employee_id_fkey';
            columns: ['employee_id'];
            isOneToOne: false;
            referencedRelation: 'employees';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'stylist_cash_handed_in_to_fkey';
            columns: ['handed_in_to'];
            isOneToOne: false;
            referencedRelation: 'members';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'stylist_cash_sale_id_fkey';
            columns: ['sale_id'];
            isOneToOne: true;
            referencedRelation: 'sales';
            referencedColumns: ['id'];
          },
        ];
      };
      subscriptions: {
        Row: {
          access_type: string;
          admin_note: string | null;
          anchor_day: number | null;
          business_id: string;
          free_until: string | null;
          grace_until: string | null;
          next_from: string | null;
          next_plan: string | null;
          paid_until: string | null;
          period_months: number | null;
          pilot_code: string | null;
          plan: string | null;
          price_country: string | null;
          trial: boolean;
          updated_at: string;
        };
        Insert: {
          access_type?: string;
          admin_note?: string | null;
          anchor_day?: number | null;
          business_id: string;
          free_until?: string | null;
          grace_until?: string | null;
          next_from?: string | null;
          next_plan?: string | null;
          paid_until?: string | null;
          period_months?: number | null;
          pilot_code?: string | null;
          plan?: string | null;
          price_country?: string | null;
          trial?: boolean;
          updated_at?: string;
        };
        Update: {
          access_type?: string;
          admin_note?: string | null;
          anchor_day?: number | null;
          business_id?: string;
          free_until?: string | null;
          grace_until?: string | null;
          next_from?: string | null;
          next_plan?: string | null;
          paid_until?: string | null;
          period_months?: number | null;
          pilot_code?: string | null;
          plan?: string | null;
          price_country?: string | null;
          trial?: boolean;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'subscriptions_business_id_fkey';
            columns: ['business_id'];
            isOneToOne: true;
            referencedRelation: 'businesses';
            referencedColumns: ['id'];
          },
        ];
      };
      supplier_payments: {
        Row: {
          amount_minor: number;
          bill_id: string | null;
          branch_id: string;
          business_date: string;
          business_id: string;
          client_ref: string | null;
          created_at: string;
          created_by: string | null;
          id: string;
          method: Database['public']['Enums']['payment_method'];
          note: string | null;
          supplier_id: string;
        };
        Insert: {
          amount_minor: number;
          bill_id?: string | null;
          branch_id: string;
          business_date: string;
          business_id: string;
          client_ref?: string | null;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          method: Database['public']['Enums']['payment_method'];
          note?: string | null;
          supplier_id: string;
        };
        Update: {
          amount_minor?: number;
          bill_id?: string | null;
          branch_id?: string;
          business_date?: string;
          business_id?: string;
          client_ref?: string | null;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          method?: Database['public']['Enums']['payment_method'];
          note?: string | null;
          supplier_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'supplier_payments_bill_id_fkey';
            columns: ['bill_id'];
            isOneToOne: false;
            referencedRelation: 'purchase_bills';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'supplier_payments_branch_id_fkey';
            columns: ['branch_id'];
            isOneToOne: false;
            referencedRelation: 'branches';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'supplier_payments_business_id_fkey';
            columns: ['business_id'];
            isOneToOne: false;
            referencedRelation: 'businesses';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'supplier_payments_created_by_fkey';
            columns: ['created_by'];
            isOneToOne: false;
            referencedRelation: 'members';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'supplier_payments_supplier_id_fkey';
            columns: ['supplier_id'];
            isOneToOne: false;
            referencedRelation: 'suppliers';
            referencedColumns: ['id'];
          },
        ];
      };
      suppliers: {
        Row: {
          active: boolean;
          business_id: string;
          created_at: string;
          id: string;
          name: string;
          phone: string | null;
          terms_days: number;
          trn: string | null;
        };
        Insert: {
          active?: boolean;
          business_id: string;
          created_at?: string;
          id?: string;
          name: string;
          phone?: string | null;
          terms_days?: number;
          trn?: string | null;
        };
        Update: {
          active?: boolean;
          business_id?: string;
          created_at?: string;
          id?: string;
          name?: string;
          phone?: string | null;
          terms_days?: number;
          trn?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'suppliers_business_id_fkey';
            columns: ['business_id'];
            isOneToOne: false;
            referencedRelation: 'businesses';
            referencedColumns: ['id'];
          },
        ];
      };
      support_ai_calls: {
        Row: {
          completion_tokens: number | null;
          created_at: string;
          error: string | null;
          id: number;
          model: string;
          ms: number | null;
          prompt_tokens: number | null;
          provider: string;
          purpose: string;
          status: number;
          thread_id: string | null;
          total_tokens: number | null;
        };
        Insert: {
          completion_tokens?: number | null;
          created_at?: string;
          error?: string | null;
          id?: never;
          model: string;
          ms?: number | null;
          prompt_tokens?: number | null;
          provider: string;
          purpose?: string;
          status: number;
          thread_id?: string | null;
          total_tokens?: number | null;
        };
        Update: {
          completion_tokens?: number | null;
          created_at?: string;
          error?: string | null;
          id?: never;
          model?: string;
          ms?: number | null;
          prompt_tokens?: number | null;
          provider?: string;
          purpose?: string;
          status?: number;
          thread_id?: string | null;
          total_tokens?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: 'support_ai_calls_thread_id_fkey';
            columns: ['thread_id'];
            isOneToOne: false;
            referencedRelation: 'support_threads';
            referencedColumns: ['id'];
          },
        ];
      };
      support_messages: {
        Row: {
          article_id: string | null;
          author: string;
          author_user_id: string | null;
          body: string;
          channel: string;
          created_at: string;
          id: string;
          layer: string | null;
          thread_id: string;
        };
        Insert: {
          article_id?: string | null;
          author: string;
          author_user_id?: string | null;
          body: string;
          channel?: string;
          created_at?: string;
          id?: string;
          layer?: string | null;
          thread_id: string;
        };
        Update: {
          article_id?: string | null;
          author?: string;
          author_user_id?: string | null;
          body?: string;
          channel?: string;
          created_at?: string;
          id?: string;
          layer?: string | null;
          thread_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'support_messages_thread_id_fkey';
            columns: ['thread_id'];
            isOneToOne: false;
            referencedRelation: 'support_threads';
            referencedColumns: ['id'];
          },
        ];
      };
      support_notes: {
        Row: {
          author: string;
          author_id: string | null;
          body: string;
          created_at: string;
          id: string;
          thread_id: string;
        };
        Insert: {
          author: string;
          author_id?: string | null;
          body: string;
          created_at?: string;
          id?: string;
          thread_id: string;
        };
        Update: {
          author?: string;
          author_id?: string | null;
          body?: string;
          created_at?: string;
          id?: string;
          thread_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'support_notes_thread_id_fkey';
            columns: ['thread_id'];
            isOneToOne: false;
            referencedRelation: 'support_threads';
            referencedColumns: ['id'];
          },
        ];
      };
      support_ratings: {
        Row: {
          created_at: string;
          id: string;
          rating: string;
          thread_id: string;
          user_id: string | null;
        };
        Insert: {
          created_at?: string;
          id?: string;
          rating: string;
          thread_id: string;
          user_id?: string | null;
        };
        Update: {
          created_at?: string;
          id?: string;
          rating?: string;
          thread_id?: string;
          user_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'support_ratings_thread_id_fkey';
            columns: ['thread_id'];
            isOneToOne: false;
            referencedRelation: 'support_threads';
            referencedColumns: ['id'];
          },
        ];
      };
      support_saved_replies: {
        Row: {
          article_id: string | null;
          body: string;
          created_at: string;
          created_by: string | null;
          id: string;
          language: string;
          phrases: string[];
          removed_at: string | null;
          title: string;
          updated_at: string;
          uses: number;
        };
        Insert: {
          article_id?: string | null;
          body: string;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          language?: string;
          phrases?: string[];
          removed_at?: string | null;
          title: string;
          updated_at?: string;
          uses?: number;
        };
        Update: {
          article_id?: string | null;
          body?: string;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          language?: string;
          phrases?: string[];
          removed_at?: string | null;
          title?: string;
          updated_at?: string;
          uses?: number;
        };
        Relationships: [];
      };
      support_threads: {
        Row: {
          alerted_at: string | null;
          assistant_claimed_at: string | null;
          business_id: string | null;
          context: NonNullable<Json>;
          created_at: string;
          email: string | null;
          guest_token_hash: string | null;
          handover: boolean;
          handover_at: string | null;
          id: string;
          last_from: string;
          last_message_at: string;
          name: string | null;
          solved_at: string | null;
          stage: string;
          stage_at: string;
          status: string;
          support_read_at: string | null;
          team_replied_at: string | null;
          test: boolean;
          test_note: string | null;
          user_id: string | null;
          user_read_at: string | null;
          support_help_turn: boolean | null;
        };
        Insert: {
          alerted_at?: string | null;
          assistant_claimed_at?: string | null;
          business_id?: string | null;
          context?: NonNullable<Json>;
          created_at?: string;
          email?: string | null;
          guest_token_hash?: string | null;
          handover?: boolean;
          handover_at?: string | null;
          id?: string;
          last_from?: string;
          last_message_at?: string;
          name?: string | null;
          solved_at?: string | null;
          stage?: string;
          stage_at?: string;
          status?: string;
          support_read_at?: string | null;
          team_replied_at?: string | null;
          test?: boolean;
          test_note?: string | null;
          user_id?: string | null;
          user_read_at?: string | null;
        };
        Update: {
          alerted_at?: string | null;
          assistant_claimed_at?: string | null;
          business_id?: string | null;
          context?: NonNullable<Json>;
          created_at?: string;
          email?: string | null;
          guest_token_hash?: string | null;
          handover?: boolean;
          handover_at?: string | null;
          id?: string;
          last_from?: string;
          last_message_at?: string;
          name?: string | null;
          solved_at?: string | null;
          stage?: string;
          stage_at?: string;
          status?: string;
          support_read_at?: string | null;
          team_replied_at?: string | null;
          test?: boolean;
          test_note?: string | null;
          user_id?: string | null;
          user_read_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'support_threads_business_id_fkey';
            columns: ['business_id'];
            isOneToOne: false;
            referencedRelation: 'businesses';
            referencedColumns: ['id'];
          },
        ];
      };
      tax_country_profiles: {
        Row: {
          cash_rounding_minor: number | null;
          country_code: string;
          currency_decimals: number;
          document_title: NonNullable<Json>;
          einvoice_turnover_minor: number | null;
          footer_statement: Json | null;
          full_invoice_title: NonNullable<Json>;
          inclusive_statement: Json | null;
          item_codes: boolean;
          last_checked: string | null;
          needs_region: boolean;
          notes: string | null;
          number_format: string;
          prices_include_tax_default: boolean;
          prices_include_tax_locked: boolean;
          receipt_language_2_default: string | null;
          receipt_language_default: string;
          registration: Json | null;
          source_url: string | null;
          support_level: string;
          tax_free_mark: Json | null;
          tax_id_2_label: Json | null;
          tax_id_2_pattern: string | null;
          tax_id_label: Json | null;
          tax_id_pattern: string | null;
          thresholds: Json | null;
          unregistered_title: Json | null;
          updated_at: string;
          updated_by: string | null;
        };
        Insert: {
          cash_rounding_minor?: number | null;
          country_code: string;
          currency_decimals?: number;
          document_title?: NonNullable<Json>;
          einvoice_turnover_minor?: number | null;
          footer_statement?: Json | null;
          full_invoice_title?: NonNullable<Json>;
          inclusive_statement?: Json | null;
          item_codes?: boolean;
          last_checked?: string | null;
          needs_region?: boolean;
          notes?: string | null;
          number_format?: string;
          prices_include_tax_default?: boolean;
          prices_include_tax_locked?: boolean;
          receipt_language_2_default?: string | null;
          receipt_language_default?: string;
          registration?: Json | null;
          source_url?: string | null;
          support_level?: string;
          tax_free_mark?: Json | null;
          tax_id_2_label?: Json | null;
          tax_id_2_pattern?: string | null;
          tax_id_label?: Json | null;
          tax_id_pattern?: string | null;
          thresholds?: Json | null;
          unregistered_title?: Json | null;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          cash_rounding_minor?: number | null;
          country_code?: string;
          currency_decimals?: number;
          document_title?: NonNullable<Json>;
          einvoice_turnover_minor?: number | null;
          footer_statement?: Json | null;
          full_invoice_title?: NonNullable<Json>;
          inclusive_statement?: Json | null;
          item_codes?: boolean;
          last_checked?: string | null;
          needs_region?: boolean;
          notes?: string | null;
          number_format?: string;
          prices_include_tax_default?: boolean;
          prices_include_tax_locked?: boolean;
          receipt_language_2_default?: string | null;
          receipt_language_default?: string;
          registration?: Json | null;
          source_url?: string | null;
          support_level?: string;
          tax_free_mark?: Json | null;
          tax_id_2_label?: Json | null;
          tax_id_2_pattern?: string | null;
          tax_id_label?: Json | null;
          tax_id_pattern?: string | null;
          thresholds?: Json | null;
          unregistered_title?: Json | null;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [];
      };
      tax_invoices: {
        Row: {
          branch_id: string;
          business_id: string;
          created_at: string;
          created_by: string | null;
          customer_address: string | null;
          customer_contact: string | null;
          customer_name: string;
          customer_state: string | null;
          customer_tax_id: string | null;
          id: string;
          payment_terms: string | null;
          sale_id: string;
          snapshot: NonNullable<Json>;
          version: number;
        };
        Insert: {
          branch_id: string;
          business_id: string;
          created_at?: string;
          created_by?: string | null;
          customer_address?: string | null;
          customer_contact?: string | null;
          customer_name: string;
          customer_state?: string | null;
          customer_tax_id?: string | null;
          id?: string;
          payment_terms?: string | null;
          sale_id: string;
          snapshot: NonNullable<Json>;
          version: number;
        };
        Update: {
          branch_id?: string;
          business_id?: string;
          created_at?: string;
          created_by?: string | null;
          customer_address?: string | null;
          customer_contact?: string | null;
          customer_name?: string;
          customer_state?: string | null;
          customer_tax_id?: string | null;
          id?: string;
          payment_terms?: string | null;
          sale_id?: string;
          snapshot?: NonNullable<Json>;
          version?: number;
        };
        Relationships: [
          {
            foreignKeyName: 'tax_invoices_branch_id_fkey';
            columns: ['branch_id'];
            isOneToOne: false;
            referencedRelation: 'branches';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'tax_invoices_business_id_fkey';
            columns: ['business_id'];
            isOneToOne: false;
            referencedRelation: 'businesses';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'tax_invoices_created_by_fkey';
            columns: ['created_by'];
            isOneToOne: false;
            referencedRelation: 'members';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'tax_invoices_sale_id_fkey';
            columns: ['sale_id'];
            isOneToOne: false;
            referencedRelation: 'sales';
            referencedColumns: ['id'];
          },
        ];
      };
      tax_rates: {
        Row: {
          country_code: string;
          rate_bps: number;
          updated_at: string;
          updated_by: string | null;
        };
        Insert: {
          country_code: string;
          rate_bps: number;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          country_code?: string;
          rate_bps?: number;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [];
      };
      tax_regions: {
        Row: {
          code_swap: Json | null;
          country_code: string;
          default_rate: number | null;
          document_title: Json | null;
          gst_state_code: string | null;
          name: string;
          needs_tax_id_2: boolean;
          receipt_language_2_default: string | null;
          receipt_language_default: string | null;
          region_code: string;
          services_taxed_default: boolean;
        };
        Insert: {
          code_swap?: Json | null;
          country_code: string;
          default_rate?: number | null;
          document_title?: Json | null;
          gst_state_code?: string | null;
          name: string;
          needs_tax_id_2?: boolean;
          receipt_language_2_default?: string | null;
          receipt_language_default?: string | null;
          region_code: string;
          services_taxed_default?: boolean;
        };
        Update: {
          code_swap?: Json | null;
          country_code?: string;
          default_rate?: number | null;
          document_title?: Json | null;
          gst_state_code?: string | null;
          name?: string;
          needs_tax_id_2?: boolean;
          receipt_language_2_default?: string | null;
          receipt_language_default?: string | null;
          region_code?: string;
          services_taxed_default?: boolean;
        };
        Relationships: [
          {
            foreignKeyName: 'tax_regions_country_code_fkey';
            columns: ['country_code'];
            isOneToOne: false;
            referencedRelation: 'tax_country_profiles';
            referencedColumns: ['country_code'];
          },
        ];
      };
      test_salons: {
        Row: {
          business_id: string;
          changed_at: string;
          changed_by: string | null;
          test: boolean;
        };
        Insert: {
          business_id: string;
          changed_at?: string;
          changed_by?: string | null;
          test: boolean;
        };
        Update: {
          business_id?: string;
          changed_at?: string;
          changed_by?: string | null;
          test?: boolean;
        };
        Relationships: [
          {
            foreignKeyName: 'test_salons_business_id_fkey';
            columns: ['business_id'];
            isOneToOne: true;
            referencedRelation: 'businesses';
            referencedColumns: ['id'];
          },
        ];
      };
      tip_payouts: {
        Row: {
          amount_minor: number;
          branch_id: string;
          business_date: string;
          business_id: string;
          client_ref: string | null;
          created_at: string;
          created_by: string | null;
          employee_id: string;
          id: string;
        };
        Insert: {
          amount_minor: number;
          branch_id: string;
          business_date: string;
          business_id: string;
          client_ref?: string | null;
          created_at?: string;
          created_by?: string | null;
          employee_id: string;
          id?: string;
        };
        Update: {
          amount_minor?: number;
          branch_id?: string;
          business_date?: string;
          business_id?: string;
          client_ref?: string | null;
          created_at?: string;
          created_by?: string | null;
          employee_id?: string;
          id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'tip_payouts_branch_id_fkey';
            columns: ['branch_id'];
            isOneToOne: false;
            referencedRelation: 'branches';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'tip_payouts_business_id_fkey';
            columns: ['business_id'];
            isOneToOne: false;
            referencedRelation: 'businesses';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'tip_payouts_created_by_fkey';
            columns: ['created_by'];
            isOneToOne: false;
            referencedRelation: 'members';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'tip_payouts_employee_id_fkey';
            columns: ['employee_id'];
            isOneToOne: false;
            referencedRelation: 'employees';
            referencedColumns: ['id'];
          },
        ];
      };
      waitlist: {
        Row: {
          appointment_id: string | null;
          branch_id: string;
          business_id: string;
          created_at: string;
          created_by: string | null;
          customer_id: string;
          day: string;
          employee_id: string | null;
          id: string;
          language: string | null;
          note: string | null;
          offered_at: string | null;
          offered_by: string | null;
          offered_time: string | null;
          option_ids: string[];
          part: string;
          pets: Json | null;
          service_ids: string[];
          source: string;
          status: string;
        };
        Insert: {
          appointment_id?: string | null;
          branch_id: string;
          business_id: string;
          created_at?: string;
          created_by?: string | null;
          customer_id: string;
          day: string;
          employee_id?: string | null;
          id?: string;
          language?: string | null;
          note?: string | null;
          offered_at?: string | null;
          offered_by?: string | null;
          offered_time?: string | null;
          option_ids?: string[];
          part?: string;
          pets?: Json | null;
          service_ids?: string[];
          source?: string;
          status?: string;
        };
        Update: {
          appointment_id?: string | null;
          branch_id?: string;
          business_id?: string;
          created_at?: string;
          created_by?: string | null;
          customer_id?: string;
          day?: string;
          employee_id?: string | null;
          id?: string;
          language?: string | null;
          note?: string | null;
          offered_at?: string | null;
          offered_by?: string | null;
          offered_time?: string | null;
          option_ids?: string[];
          part?: string;
          pets?: Json | null;
          service_ids?: string[];
          source?: string;
          status?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'waitlist_appointment_id_fkey';
            columns: ['appointment_id'];
            isOneToOne: false;
            referencedRelation: 'appointments';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'waitlist_branch_id_fkey';
            columns: ['branch_id'];
            isOneToOne: false;
            referencedRelation: 'branches';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'waitlist_business_id_fkey';
            columns: ['business_id'];
            isOneToOne: false;
            referencedRelation: 'businesses';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'waitlist_customer_id_fkey';
            columns: ['customer_id'];
            isOneToOne: false;
            referencedRelation: 'customers';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'waitlist_employee_id_fkey';
            columns: ['employee_id'];
            isOneToOne: false;
            referencedRelation: 'employees';
            referencedColumns: ['id'];
          },
        ];
      };
      web_push_subscriptions: {
        Row: {
          auth: string;
          branch_id: string | null;
          business_id: string;
          created_at: string;
          device_label: string | null;
          endpoint: string;
          id: string;
          language: string;
          last_used_at: string;
          member_id: string;
          p256dh: string;
          user_id: string;
        };
        Insert: {
          auth: string;
          branch_id?: string | null;
          business_id: string;
          created_at?: string;
          device_label?: string | null;
          endpoint: string;
          id?: string;
          language?: string;
          last_used_at?: string;
          member_id: string;
          p256dh: string;
          user_id: string;
        };
        Update: {
          auth?: string;
          branch_id?: string | null;
          business_id?: string;
          created_at?: string;
          device_label?: string | null;
          endpoint?: string;
          id?: string;
          language?: string;
          last_used_at?: string;
          member_id?: string;
          p256dh?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'web_push_subscriptions_branch_id_fkey';
            columns: ['branch_id'];
            isOneToOne: false;
            referencedRelation: 'branches';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'web_push_subscriptions_business_id_fkey';
            columns: ['business_id'];
            isOneToOne: false;
            referencedRelation: 'businesses';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'web_push_subscriptions_member_id_fkey';
            columns: ['member_id'];
            isOneToOne: false;
            referencedRelation: 'members';
            referencedColumns: ['id'];
          },
        ];
      };
      web_push_test_sink: {
        Row: {
          prefix: string;
        };
        Insert: {
          prefix: string;
        };
        Update: {
          prefix?: string;
        };
        Relationships: [];
      };
    };
    Views: {
      appointment_blocks: {
        Row: {
          appointment_id: string | null;
          branch_id: string | null;
          business_date: string | null;
          business_id: string | null;
          employee_id: string | null;
          free_from: number | null;
          free_min: number | null;
          group_id: string | null;
          minutes: number | null;
          part: string | null;
          room_id: string | null;
          starts_at: string | null;
          status: Database['public']['Enums']['appointment_status'] | null;
          travel_after: number | null;
          travel_before: number | null;
          who: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'appointments_branch_id_fkey';
            columns: ['branch_id'];
            isOneToOne: false;
            referencedRelation: 'branches';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'appointments_business_id_fkey';
            columns: ['business_id'];
            isOneToOne: false;
            referencedRelation: 'businesses';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'appointments_group_id_fkey';
            columns: ['group_id'];
            isOneToOne: false;
            referencedRelation: 'booking_groups';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'appointments_room_id_fkey';
            columns: ['room_id'];
            isOneToOne: false;
            referencedRelation: 'rooms';
            referencedColumns: ['id'];
          },
        ];
      };
      refund_tip_people: {
        Row: {
          branch_id: string | null;
          business_date: string | null;
          refund_id: string | null;
          sale_branch_id: string | null;
          tip_employee_id: string | null;
          tip_minor: number | null;
        };
        Relationships: [];
      };
      sale_line_people: {
        Row: {
          bather: boolean | null;
          commission_bps: number | null;
          commission_minor: number | null;
          employee_id: string | null;
          kind: Database['public']['Enums']['sale_line_kind'] | null;
          name_snapshot: string | null;
          net_minor: number | null;
          option_id: string | null;
          pet_id: string | null;
          qty: number | null;
          returned_on: string | null;
          sale_id: string | null;
          sale_line_id: string | null;
          service_id: string | null;
          value_minor: number | null;
          vat_minor: number | null;
        };
        Relationships: [];
      };
      sale_tip_people: {
        Row: {
          branch_id: string | null;
          business_date: string | null;
          sale_id: string | null;
          tip_employee_id: string | null;
          tip_minor: number | null;
        };
        Relationships: [];
      };
    };
    Functions: {
      accept_terms: {
        Args: { p_marketing?: boolean; p_version: string; p_whatsapp?: boolean };
        Returns: Json;
      };
      account_language: { Args: { p_user: string }; Returns: string };
      account_name: { Args: { p_user: string }; Returns: string };
      account_totals: {
        Args: { p_business: string; p_from?: string; p_to?: string };
        Returns: {
          account_id: string;
          code: string;
          credit_minor: number;
          debit_minor: number;
          name: string;
          system_key: string;
          type: Database['public']['Enums']['account_type'];
        }[];
      };
      acct: { Args: { p_business: string; p_key: string }; Returns: string };
      add_drawer_cash: { Args: { p: Json }; Returns: Json };
      add_home_accounts: { Args: { p_business: string }; Returns: undefined };
      add_leave: { Args: { p: Json }; Returns: Json };
      add_prepaid_account: { Args: { p_business: string }; Returns: undefined };
      add_service_note: {
        Args: { p_branch: string; p_customer: string; p_note: string };
        Returns: Json;
      };
      adjust_loyalty: { Args: { p: Json }; Returns: Json };
      adjust_stock: { Args: { p: Json }; Returns: Json };
      admin_accounts: {
        Args: Record<PropertyKey, never>;
        Returns: {
          active: boolean;
          business_id: string;
          confirmed: boolean;
          created_at: string;
          deleted_at: string;
          display_name: string;
          email: string;
          last_active: string;
          last_sign_in_at: string;
          phone: string;
          platform_owner: boolean;
          provider: string;
          role: string;
          salon: string;
          user_id: string;
          username: string;
          whatsapp_ok: boolean;
          whatsapp_ok_at: string;
        }[];
      };
      admin_activate: {
        Args: {
          p_amount_minor: number;
          p_business: string;
          p_method?: string;
          p_months: number;
          p_note: string;
          p_plan?: string;
        };
        Returns: string;
      };
      admin_activity: {
        Args: { p_business?: string; p_kind?: string; p_limit?: number };
        Returns: {
          actor: string;
          business_id: string;
          created_at: string;
          id: string;
          kind: string;
          salon: string;
          summary: string;
          timezone: string;
        }[];
      };
      admin_ai_use: { Args: { p_days?: number }; Returns: Json };
      admin_answer_request: {
        Args: { p_access?: Json; p_answer: string; p_business: string; p_message: string };
        Returns: undefined;
      };
      admin_billing_preview: { Args: Record<PropertyKey, never>; Returns: Json };
      admin_card_payments: {
        Args: Record<PropertyKey, never>;
        Returns: {
          amount_minor: number;
          code: string;
          created_at: string;
          customer_email: string;
          extra_people: number;
          id: string;
          mode: string;
          months: number;
          note: string;
          order_id: string;
          paid_at: string;
          paid_currency: string;
          paid_minor: number;
          salon: string;
          status: string;
        }[];
      };
      admin_change_rate: { Args: { p: Json }; Returns: string };
      admin_close_import: {
        Args: { p_answer?: string; p_done: boolean; p_request: string };
        Returns: undefined;
      };
      admin_close_salon: { Args: { p_business: string; p_note: string }; Returns: undefined };
      admin_coming_up: { Args: Record<PropertyKey, never>; Returns: Json };
      admin_change_legal_page: {
        Args: { p_date: string; p_important: boolean; p_page: string; p_reason: string };
        Returns: Json;
      };
      admin_company: { Args: Record<PropertyKey, never>; Returns: Json };
      admin_create_pilot_code: { Args: { p: Json }; Returns: string };
      admin_console_alerts: { Args: never; Returns: Json };
      admin_console_news: { Args: never; Returns: number };
      admin_console_phone_off: { Args: { p_endpoint: string }; Returns: undefined };
      admin_console_phone_on: { Args: { p_auth: string; p_endpoint: string; p_label?: string; p_language?: string; p_p256dh: string }; Returns: undefined };
      admin_console_phone_test: { Args: { p_endpoint: string }; Returns: undefined };
      admin_console_seen: { Args: never; Returns: undefined };
      admin_data_settings: { Args: Record<PropertyKey, never>; Returns: Json };
      admin_decide_pilot_application: { Args: { p_approve: boolean; p_id: string }; Returns: Json };
      admin_delete_account: { Args: { p_reason: string; p_user: string }; Returns: string };
      admin_delete_salon_data: {
        Args: { p_business: string; p_confirm: string; p_reason: string };
        Returns: Json;
      };
      admin_disable_pilot_code: { Args: { p_code: string }; Returns: undefined };
      admin_end_plan: { Args: { p_business: string; p_note: string }; Returns: undefined };
      admin_export_page: {
        Args: { p_branch?: string; p_export: string; p_file: string; p_from?: number };
        Returns: Json;
      };
      admin_export_start: { Args: { p_business: string; p_reason: string }; Returns: Json };
      admin_fx_rates: { Args: Record<PropertyKey, never>; Returns: Json };
      admin_owner_emails: { Args: Record<PropertyKey, never>; Returns: Json };
      admin_night_copies: { Args: Record<PropertyKey, never>; Returns: Json };
      admin_night_key: { Args: { p_ends_on: string }; Returns: undefined };
      admin_night_now: { Args: Record<PropertyKey, never>; Returns: string };
      admin_night_pause: { Args: { p_hours: number }; Returns: undefined };
      admin_health: { Args: Record<PropertyKey, never>; Returns: Json };
      admin_help_stats: { Args: { p_days?: number }; Returns: Json };
      admin_import_requests: { Args: Record<PropertyKey, never>; Returns: Json };
      admin_invoices: { Args: { p_business?: string }; Returns: Json };
      admin_keep_account: { Args: { p_user: string }; Returns: undefined };
      admin_keep_salon_data: { Args: { p_business: string; p_reason: string }; Returns: undefined };
      admin_log_contact: {
        Args: { p_about?: string; p_business: string; p_channel: string };
        Returns: undefined;
      };
      admin_mark_payment: {
        Args: { p_event: string; p_mark: string; p_reason: string };
        Returns: undefined;
      };
      admin_no_salon_accounts: {
        Args: Record<PropertyKey, never>;
        Returns: {
          created_at: string;
          delete_on: string;
          delete_reason: string;
          email: string;
          language: string;
          last_sign_in_at: string;
          name: string;
          platform_owner: boolean;
          reminded_at: string;
          reminders: number;
          user_id: string;
        }[];
      };
      admin_open_import: { Args: { p_request: string }; Returns: string };
      admin_overview: { Args: Record<PropertyKey, never>; Returns: Json };
      admin_payments: {
        Args: Record<PropertyKey, never>;
        Returns: {
          amount_minor: number;
          business_id: string;
          by_name: string;
          closed: boolean;
          code: string;
          counted: boolean;
          created_at: string;
          currency: string;
          id: string;
          mark: string;
          mark_reason: string;
          marked_at: string;
          marked_by_name: string;
          method: string;
          months: number;
          note: string;
          paid_until: string;
          refunded_minor: number;
          salon: string;
          test_salon: boolean;
        }[];
      };
      admin_people: {
        Args: { p_business: string; p_search: string };
        Returns: {
          created_at: string;
          detail: string;
          erased_at: string;
          id: string;
          kind: string;
          name: string;
          phone: string;
        }[];
      };
      admin_person_erase: {
        Args: {
          p_business: string;
          p_confirm: string;
          p_id: string;
          p_kind: string;
          p_reason: string;
        };
        Returns: Json;
      };
      admin_person_export: {
        Args: { p_business: string; p_id: string; p_kind: string; p_reason: string };
        Returns: Json;
      };
      admin_pilot_applications: {
        Args: Record<PropertyKey, never>;
        Returns: {
          area: string;
          code: string;
          created_at: string;
          decided_at: string;
          emirate: string;
          id: string;
          language: string;
          name: string;
          salon_name: string;
          salon_type: string;
          staff_count: number;
          status: string;
          whatsapp: string;
          whatsapp_ok: boolean;
        }[];
      };
      admin_pilot_codes: {
        Args: Record<PropertyKey, never>;
        Returns: {
          code: string;
          created_at: string;
          created_by: string;
          days: number;
          disabled: boolean;
          expires_on: string;
          max_uses: number;
          note: string;
          uses: number;
        }[];
      };
      admin_plan_events: {
        Args: { p_limit?: number };
        Returns: {
          amount_minor: number;
          business_id: string;
          by_name: string;
          created_at: string;
          currency: string;
          id: string;
          kind: string;
          mark: string;
          mark_reason: string;
          months: number;
          note: string;
          paid_until: string;
          salon: string;
          stack_months: number;
          stack_payments: number;
        }[];
      };
      admin_plan_lists: { Args: Record<PropertyKey, never>; Returns: Json };
      admin_platform_audit: {
        Args: { p_limit?: number };
        Returns: {
          action: string;
          actor: string;
          after: Json;
          before: Json;
          created_at: string;
          id: string;
          salon: string;
          subject: string;
        }[];
      };
      admin_price_list: { Args: Record<PropertyKey, never>; Returns: Json };
      admin_record_refund: {
        Args: { p_amount_minor: number; p_event: string; p_reason: string };
        Returns: Json;
      };
      admin_remove_saved_reply: { Args: { p_id: string }; Returns: undefined };
      admin_reopen_salon: { Args: { p_business: string; p_reason: string }; Returns: undefined };
      admin_revenue: { Args: Record<PropertyKey, never>; Returns: Json };
      admin_salon_activity: { Args: { p_limit?: number }; Returns: Json };
      admin_salon_consents: { Args: { p_business: string }; Returns: Json };
      admin_salon_deletion: { Args: { p_business: string }; Returns: Json };
      admin_salon_duplicates: {
        Args: Record<PropertyKey, never>;
        Returns: {
          business_id: string;
          others: Json;
          reason: string;
        }[];
      };
      admin_salon_extras: {
        Args: Record<PropertyKey, never>;
        Returns: {
          business_id: string;
          contacted_at: string;
          email: string;
          grace_until: string;
          language: string;
          local_currency: string;
          mode: string;
          owner_last_sign_in_at: string;
          phone: string;
          request_first_at: string;
          request_times: number;
          revenue: Json;
          whatsapp: string;
          whatsapp_ok_at: string;
        }[];
      };
      admin_salon_list: { Args: Record<PropertyKey, never>; Returns: Json };
      admin_salon_plans: {
        Args: Record<PropertyKey, never>;
        Returns: {
          business_id: string;
          card_country: string;
          next_from: string;
          next_plan: string;
          period_months: number;
          plan: string;
          price_country: string;
          price_list: string;
        }[];
      };
      admin_salon_prices: { Args: { p_business: string }; Returns: Json };
      admin_salon_stats: {
        Args: Record<PropertyKey, never>;
        Returns: {
          business_id: string;
          closed: boolean;
          currency: string;
          customers: number;
          last_sale_at: string;
          last_sign_in_at: string;
          mode: string;
          sales_30d: number;
          sales_month_minor: number;
          services: number;
          staff: number;
        }[];
      };
      admin_salon_stats_list: { Args: Record<PropertyKey, never>; Returns: Json };
      admin_salons: {
        Args: Record<PropertyKey, never>;
        Returns: {
          access_type: string;
          active: boolean;
          admin_note: string;
          branches: number;
          business_id: string;
          close_note: string;
          closed_at: string;
          closed_by_name: string;
          code: string;
          country_code: string;
          created_at: string;
          ended_on: string;
          free_until: string;
          last_active: string;
          monthly_minor: number;
          name: string;
          owner_deleted_at: string;
          owner_email: string;
          owner_name: string;
          paid_until: string;
          people: number;
          pilot_code: string;
          plan_currency: string;
          request_note: string;
          requested_at: string;
          requested_months: number;
          staff: number;
          status: string;
          timezone: string;
          trial: boolean;
        }[];
      };
      admin_save_reply: {
        Args: {
          p_article?: string;
          p_body: string;
          p_id?: string;
          p_language?: string;
          p_phrases?: string[];
          p_title: string;
        };
        Returns: string;
      };
      admin_saved_replies: { Args: Record<PropertyKey, never>; Returns: Json };
      admin_set_access: { Args: { p: Json; p_business: string }; Returns: Json };
      admin_set_bank_transfer: { Args: { p_on: boolean }; Returns: undefined };
      admin_set_billing: { Args: { p: Json }; Returns: Json };
      admin_set_card_payments: { Args: { p_mode: string }; Returns: undefined };
      admin_set_company: { Args: { p: Json; p_reason?: string }; Returns: Json };
      admin_set_contact: { Args: { p_message: string; p_number: string }; Returns: Json };
      admin_set_lower_country: {
        Args: { p_country: string; p_dial: string; p_included: boolean; p_reason: string };
        Returns: Json;
      };
      admin_set_new_plans: { Args: { p_on: boolean; p_reason: string }; Returns: Json };
      admin_set_payment_details: { Args: { p: Json }; Returns: undefined };
      admin_set_plan_price: {
        Args: { p_lengths: Json; p_list: string; p_plan: string; p_reason: string };
        Returns: Json;
      };
      admin_set_platform_owner: { Args: { p_email: string; p_on: boolean }; Returns: undefined };
      admin_set_price: {
        Args: { p_currency: string; p_lengths: Json; p_reason: string };
        Returns: Json;
      };
      admin_set_price_country: { Args: { p: Json }; Returns: undefined };
      admin_set_reporting_currency: { Args: { p_currency: string }; Returns: string };
      admin_set_retention: { Args: { p_months: number; p_reason: string }; Returns: Json };
      admin_set_support_assistant: { Args: { p_on: boolean }; Returns: undefined };
      admin_set_support_level: {
        Args: { p_country: string; p_level: string; p_reason: string };
        Returns: undefined;
      };
      admin_set_tax: {
        Args: { p_rates: Json; p_reason: string; p_registered: boolean };
        Returns: Json;
      };
      admin_set_test_salon: { Args: { p_business: string; p_test: boolean }; Returns: boolean };
      admin_setup_reminder: { Args: { p_user: string }; Returns: undefined };
      admin_signups_weekly: { Args: { p_weeks?: number }; Returns: Json };
      admin_support_add_note: { Args: { p_body: string; p_thread: string }; Returns: undefined };
      admin_support_close: { Args: { p_thread: string }; Returns: undefined };
      admin_support_reply: { Args: { p_body: string; p_thread: string }; Returns: undefined };
      admin_support_reply_close: { Args: { p_body: string; p_thread: string }; Returns: undefined };
      admin_support_set_stage: {
        Args: { p_reason?: string; p_stage: string; p_thread: string };
        Returns: undefined;
      };
      admin_support_set_test: {
        Args: { p_reason: string; p_test: boolean; p_thread: string };
        Returns: undefined;
      };
      admin_support_stats: { Args: Record<PropertyKey, never>; Returns: Json };
      admin_support_thread: { Args: { p_thread: string }; Returns: Json };
      admin_support_threads: {
        Args: Record<PropertyKey, never>;
        Returns: {
          context: Json;
          created_at: string;
          email: string;
          first_asked_at: string;
          first_reply_at: string;
          handover: boolean;
          id: string;
          last_from: string;
          last_message_at: string;
          preview: string;
          rating: string;
          role: string;
          round_asked_at: string;
          round_reply_at: string;
          salon: string;
          salon_code: string;
          stage: string;
          stage_at: string;
          status: string;
          test: boolean;
          unread: number;
          who: string;
        }[];
      };
      admin_support_waiting: { Args: Record<PropertyKey, never>; Returns: number };
      admin_support_whatsapp: { Args: { p_body: string; p_thread: string }; Returns: string };
      admin_tax: { Args: Record<PropertyKey, never>; Returns: Json };
      admin_tax_countries: { Args: Record<PropertyKey, never>; Returns: Json };
      admin_tax_rates: { Args: { p_country: string }; Returns: Json };
      admin_terms: { Args: Record<PropertyKey, never>; Returns: Json };
      admin_test_salons: {
        Args: Record<PropertyKey, never>;
        Returns: {
          business_id: string;
        }[];
      };
      admin_turn_billing_on: { Args: { p_confirm?: string; p_way: string }; Returns: Json };
      aed_rate: { Args: { p_currency: string }; Returns: number };
      alert_key: {
        Args: { a: Database['public']['Tables']['appointments']['Row'] };
        Returns: string;
      };
      allocate_minor: { Args: { p_total: number; p_weights: number[] }; Returns: number[] };
      answer_booking: {
        Args: { p_id: string; p_reason?: string; p_yes: boolean };
        Returns: undefined;
      };
      apply_country: { Args: { p: Json }; Returns: undefined };
      apply_for_pilot: { Args: { p: Json }; Returns: Json };
      appointment_for_update: {
        Args: { p_id: string };
        Returns: {
          bath_ended_at: string | null;
          bath_min: number | null;
          bath_started_at: string | null;
          bather_any: boolean;
          bather_id: string | null;
          booking_token: string | null;
          branch_id: string;
          business_date: string;
          business_id: string;
          cancel_reason: string | null;
          cancelled_by: string | null;
          checked_in_at: string | null;
          completed_at: string | null;
          created_at: string;
          created_by: string | null;
          customer_id: string | null;
          customer_name: string | null;
          deposit_method: Database['public']['Enums']['payment_method'] | null;
          deposit_minor: number;
          deposit_status: Database['public']['Enums']['deposit_status'];
          duration_min: number;
          employee_id: string | null;
          groom_started_at: string | null;
          groomer_any: boolean;
          group_id: string | null;
          id: string;
          import_id: string | null;
          language: string | null;
          let_in_by: string | null;
          let_in_reason: string | null;
          notes: string | null;
          pet_coat: string | null;
          pet_id: string | null;
          pet_size: string | null;
          picked_up_at: string | null;
          ready_at: string | null;
          room_id: string | null;
          sale_id: string | null;
          scheduled_at: string;
          source: Database['public']['Enums']['appointment_source'];
          started_at: string | null;
          status: Database['public']['Enums']['appointment_status'];
          updated_at: string;
          wait_notified_at: string | null;
        };
        SetofOptions: {
          from: '*';
          to: 'appointments';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      approve_cash_closing: { Args: { p_id: string }; Returns: Json };
      approve_payroll: { Args: { p_reason?: string; p_run: string }; Returns: undefined };
      approve_with_pin: {
        Args: {
          p_action: string;
          p_amount?: number;
          p_approver: string;
          p_branch: string;
          p_details?: Json;
          p_pin: string;
          p_reason?: string;
        };
        Returns: Json;
      };
      approvers: {
        Args: { p_branch: string };
        Returns: {
          locked: boolean;
          member_id: string;
          name: string;
          role: Database['public']['Enums']['member_role'];
        }[];
      };
      area_for: {
        Args: { p_branch: string; p_lat: number; p_lng: number };
        Returns: {
          area_id: string;
          distance_m: number;
          fee_minor: number;
          min_order_minor: number;
        }[];
      };
      attach_document_evidence: {
        Args: { p_document: string; p_path: string };
        Returns: undefined;
      };
      attach_receipt: {
        Args: { p_id: string; p_kind: string; p_path: string };
        Returns: undefined;
      };
      attach_wps_evidence: { Args: { p_line: string; p_path: string }; Returns: undefined };
      attendance_day: {
        Args: { p_branch: string; p_date?: string };
        Returns: {
          break_minutes: number;
          break_started_at: string;
          clock_in: string;
          clock_out: string;
          colour: string;
          employee_id: string;
          full_name: string;
          late: boolean;
          late_minutes: number;
          leave: string;
          role_title: string;
          shift_end: string;
          shift_start: string;
          status: string;
        }[];
      };
      available_slots: {
        Args: {
          p_branch: string;
          p_date: string;
          p_day_off?: boolean;
          p_duration: number;
          p_employee?: string;
          p_free_from?: number;
          p_free_min?: number;
          p_travel?: number;
        };
        Returns: {
          available: boolean;
          slot: string;
          starts_at: string;
        }[];
      };
      backfill_booking_old_links: { Args: Record<PropertyKey, never>; Returns: number };
      before_tax: {
        Args: { p_amount: number; p_branch: string; p_category: string };
        Returns: number;
      };
      billing_would_close: {
        Args: Record<PropertyKey, never>;
        Returns: {
          business_id: string;
          code: string;
          name: string;
          test: boolean;
        }[];
      };
      book_import_rows: {
        Args: { i: Database['public']['Tables']['imports']['Row']; p_done: Json; p_member: string };
        Returns: undefined;
      };
      book_slots: {
        Args: {
          p_after?: number;
          p_before?: number;
          p_branch: string;
          p_date: string;
          p_day_off?: boolean;
          p_duration: number;
          p_employee?: string;
          p_except?: string;
          p_group?: string;
          p_people?: number;
        };
        Returns: {
          available: boolean;
          slot: string;
          starts_at: string;
        }[];
      };
      booked_bath_min: {
        Args: { a: Database['public']['Tables']['appointments']['Row'] };
        Returns: number;
      };
      booked_wants: { Args: { p_ids: string[] }; Returns: Json };
      booking_branch: {
        Args: { p_slug: string };
        Returns: {
          address: string | null;
          booking_slug: string | null;
          business_id: string;
          cover_path: string | null;
          created_at: string;
          einvoice_turnover: boolean;
          google_review_on: boolean;
          google_review_since: string | null;
          google_review_url: string | null;
          id: string;
          instagram: string | null;
          invoice_prefix: string | null;
          lat: number | null;
          legal_name: string | null;
          licence_label: string | null;
          licence_number: string | null;
          lng: number | null;
          logo_path: string | null;
          logo_source_path: string | null;
          logo_square_path: string | null;
          mode: Database['public']['Enums']['salon_mode'];
          name: string;
          opening_hours: NonNullable<Json>;
          phone: string | null;
          receipt_language: string;
          receipt_language_2: string | null;
          settings: NonNullable<Json>;
          tax_id_2: string | null;
          tax_id_label: string;
          tax_inclusive: boolean;
          tax_name: string;
          tax_rate_bps: number;
          tax_region: string | null;
          tax2_name: string | null;
          tax2_rate_bps: number;
          trade_name: string | null;
          trn: string | null;
          us_combined_rate: number | null;
          us_services_taxed: boolean;
          vat_mode: Database['public']['Enums']['vat_mode'];
        };
        SetofOptions: {
          from: '*';
          to: 'branches';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      booking_hours_problem: {
        Args: { a: Database['public']['Tables']['appointments']['Row'] };
        Returns: string;
      };
      booking_length: {
        Args: { p_business: string; p_home?: boolean; p_services: string[] };
        Returns: {
          minutes: number;
          needs_room: boolean;
        }[];
      };
      booking_message: { Args: { p_id: string }; Returns: Json };
      booking_messenger: {
        Args: { a: Database['public']['Tables']['appointments']['Row'] };
        Returns: {
          active: boolean;
          business_id: string;
          created_at: string;
          default_branch_id: string | null;
          display_name: string;
          id: string;
          phone: string | null;
          role: Database['public']['Enums']['member_role'];
          user_id: string;
          username: string | null;
        };
        SetofOptions: {
          from: 'appointments';
          to: 'members';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      booking_mover: {
        Args: { a: Database['public']['Tables']['appointments']['Row']; p_employee: string };
        Returns: {
          active: boolean;
          business_id: string;
          created_at: string;
          default_branch_id: string | null;
          display_name: string;
          id: string;
          phone: string | null;
          role: Database['public']['Enums']['member_role'];
          user_id: string;
          username: string | null;
        };
        SetofOptions: {
          from: '*';
          to: 'members';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      booking_people: {
        Args: { a: Database['public']['Tables']['appointments']['Row'] };
        Returns: string;
      };
      booking_pets: {
        Args: { a: Database['public']['Tables']['appointments']['Row'] };
        Returns: Json;
      };
      branch_business: { Args: { p_branch: string }; Returns: string };
      branch_control: { Args: { p_branch: string; p_key: string }; Returns: Json };
      branch_controls: { Args: { p_branch: string }; Returns: Json };
      branch_day_end: { Args: { p_at?: string; p_branch: string }; Returns: string };
      branch_days: { Args: { p_branch: string }; Returns: Json };
      branch_hours: { Args: { p_branch: string; p_from: string; p_to: string }; Returns: Json };
      branch_hours_list: { Args: { p_branch: string }; Returns: Json };
      branch_hygiene_items: { Args: { p_branch: string }; Returns: string[] };
      branch_prefix: {
        Args: { p_branch?: string; p_business: string; p_name: string };
        Returns: string;
      };
      branch_setting: { Args: { p_branch: string; p_default: Json; p_key: string }; Returns: Json };
      branch_today: { Args: { p_branch: string }; Returns: string };
      branch_tz: { Args: { p_branch: string }; Returns: string };
      branch_tz_on: { Args: { p_branch: string; p_date: string }; Returns: string };
      breaks_on: {
        Args: { p_branch: string; p_date: string; p_employee?: string };
        Returns: unknown;
      };
      business_day: { Args: { p_at: string; p_branch: string }; Returns: string };
      business_today: { Args: { p_business: string }; Returns: string };
      busy_times: {
        Args: { p_branch: string; p_date?: string };
        Returns: {
          appointment_id: string;
          duration_min: number;
          employee_id: string;
          free_from_min: number | null;
          free_min: number | null;
          scheduled_at: string;
          status: Database['public']['Enums']['appointment_status'];
          travel_after_min: number;
          travel_before_min: number;
        }[];
      };
      can_see_leave: { Args: { p_employee: string }; Returns: boolean };
      can_see_pay: { Args: { p_employee: string }; Returns: boolean };
      can_use_branch: { Args: { p_branch: string }; Returns: boolean };
      cancel_appointment: {
        Args: { p_approval?: string; p_by?: string; p_id: string; p_reason: string; p_refund_deposit?: boolean };
        Returns: string;
      };
      cancel_delivery: { Args: { p_delivery: string; p_reason: string }; Returns: undefined };
      cancel_group: {
        Args: {
          p_approval?: string;
          p_by?: string;
          p_group: string;
          p_reason: string;
          p_refund_deposit?: boolean;
        };
        Returns: string;
      };
      cancel_leave: { Args: { p_id: string; p_reason?: string }; Returns: undefined };
      cancel_membership: { Args: { p: Json }; Returns: Json };
      cancel_opening_balance: { Args: { p: Json }; Returns: Json };
      cancel_series: { Args: { p_by?: string; p_id: string; p_reason: string }; Returns: Json };
      card_checkout_opened: { Args: { p_checkout_id: string; p_id: string }; Returns: undefined };
      card_checkout_start: {
        Args: { p_business: string; p_months: number; p_plan?: string };
        Returns: Json;
      };
      card_customer: { Args: { p_token: string }; Returns: string };
      card_payment_completed: { Args: { p: Json }; Returns: Json };
      card_payment_disputed: { Args: { p: Json }; Returns: Json };
      card_payment_event: {
        Args: { c: Database['public']['Tables']['card_payments']['Row'] };
        Returns: string;
      };
      card_payment_of: {
        Args: { p: Json };
        Returns: {
          amount_minor: number;
          business_id: string | null;
          charged_currency: string | null;
          charged_minor: number | null;
          checkout_id: string | null;
          created_at: string;
          created_by: string | null;
          credit_minor: number;
          currency: string;
          customer_country: string | null;
          customer_email: string | null;
          deleted_salon: string | null;
          extra_people: number;
          id: string;
          mode: string;
          months: number;
          note: string | null;
          order_id: string | null;
          paid_at: string | null;
          paid_currency: string | null;
          paid_minor: number | null;
          paid_until: string | null;
          people: number;
          plan: string | null;
          price_list: string | null;
          price_minor: number | null;
          refunded_at: string | null;
          status: string;
          tax_minor: number | null;
          transaction_id: string | null;
        };
        SetofOptions: {
          from: '*';
          to: 'card_payments';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      card_payment_refunded: { Args: { p: Json }; Returns: Json };
      cash_breakdown: {
        Args: { p_branch: string; p_date?: string };
        Returns: {
          amount_minor: number;
          entries: number;
          kind: string;
        }[];
      };
      cash_rounding_of: { Args: { p_due: number; p_step: number }; Returns: number };
      cash_visible: {
        Args: {
          p_branch: string;
          p_date: string;
          p_role: Database['public']['Enums']['member_role'];
        };
        Returns: boolean;
      };
      cash_with_stylists: { Args: { p_branch: string; p_date: string }; Returns: Json };
      change_country: { Args: { p: Json }; Returns: undefined };
      change_leave_pay: { Args: { p_id: string; p_pay: string }; Returns: undefined };
      change_salon_code: { Args: { p_business: string; p_code: string }; Returns: string };
      check_in: { Args: { p_id: string }; Returns: undefined };
      check_in_pets: { Args: { p: Json }; Returns: undefined };
      check_pin: { Args: { p_member: string; p_pin: string }; Returns: boolean };
      claim_account_deletions: {
        Args: Record<PropertyKey, never>;
        Returns: {
          user_id: string;
        }[];
      };
      claim_licence_reminder: {
        Args: Record<PropertyKey, never>;
        Returns: {
          admin_emails: string[];
          company_name: string;
          days_left: number;
          expires_on: string;
          licence_number: string;
        }[];
      };
      claim_owner_emails: {
        Args: { p_tells?: boolean };
        Returns: {
          data: Json;
          email: string;
          id: string;
          kind: string;
          language: string;
          owner_name: string;
          salon: string;
        }[];
      };
      claim_pending_push: {
        Args: { p_limit?: number };
        Returns: {
          body: string;
          currency: string;
          data: Json;
          entity_id: string;
          entity_type: string;
          id: string;
          language: string;
          member_id: string;
          timezone: string;
          title: string;
          tokens: string[];
          type: string;
          web: Json;
        }[];
      };
      claim_pilot_alerts: {
        Args: Record<PropertyKey, never>;
        Returns: {
          admin_emails: string[];
          area: string;
          created_at: string;
          emirate: string;
          id: string;
          language: string;
          name: string;
          salon_name: string;
          salon_type: string;
          staff_count: number;
          whatsapp: string;
          whatsapp_ok: boolean;
        }[];
      };
      claim_plan_alerts: {
        Args: Record<PropertyKey, never>;
        Returns: {
          admin_emails: string[];
          amount_minor: number;
          base_minor: number;
          code: string;
          country_code: string;
          currency: string;
          event_id: string;
          extra_person_minor: number;
          included_people: number;
          monthly_minor: number;
          months: number;
          note: string;
          owner_email: string;
          owner_name: string;
          people: number;
          plan: string;
          requested_at: string;
          salon: string;
        }[];
      };
      claim_salon_deletions: {
        Args: Record<PropertyKey, never>;
        Returns: {
          business_id: string;
          code: string;
          id: string;
        }[];
      };
      claim_support_alerts: {
        Args: Record<PropertyKey, never>;
        Returns: {
          admin_emails: string[];
          email: string;
          preview: string;
          salon: string;
          salon_code: string;
          thread_id: string;
          who: string;
        }[];
      };
      claim_support_assistant: {
        Args: Record<PropertyKey, never>;
        Returns: {
          context: Json;
          country_code: string;
          messages: Json;
          modes: string;
          people: number;
          plan_active: boolean;
          role: string;
          salon: string;
          signed_in: boolean;
          thread_id: string;
          who: string;
        }[];
      };
      clean_address: { Args: { p: Json }; Returns: Json };
      client_card: { Args: { p_branch: string; p_customer: string }; Returns: Json };
      clock: { Args: { p: Json }; Returns: Json };
      close_import_request: {
        Args: { p_answer: string; p_id: string; p_status: string };
        Returns: {
          about: string;
          answer: string | null;
          branch_id: string;
          business_id: string;
          closed_at: string | null;
          consent_at: string;
          consent_by: string | null;
          created_at: string;
          delete_after: string;
          file_path: string | null;
          id: string;
          note: string | null;
          source: string;
          status: string;
        };
        SetofOptions: {
          from: '*';
          to: 'import_requests';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      close_open_shifts: { Args: { p_now?: string }; Returns: number };
      close_period: { Args: { p_business: string; p_month: string }; Returns: undefined };
      closing_history: {
        Args: { p_branch: string; p_days?: number };
        Returns: {
          business_date: string;
          closing_id: string;
          counted_cash_minor: number;
          counted_with: string;
          day_state: string;
          expected_cash_minor: number;
          reason: string;
          status: string;
          variance_minor: number;
        }[];
      };
      closing_preview: { Args: { p_branch: string; p_date?: string }; Returns: Json };
      commission_by_day: {
        Args: { p_branch: string; p_from: string; p_to: string };
        Returns: {
          commission_minor: number;
          day: string;
          employee_id: string;
          full_name: string;
          sales_minor: number;
        }[];
      };
      commission_for: { Args: { p_employee: string; p_period: string }; Returns: number };
      commission_month: {
        Args: { p_branch: string; p_month: string };
        Returns: {
          active: boolean;
          can_pay: boolean;
          commission_minor: number;
          employee_id: string;
          full_name: string;
          in_payroll: boolean;
          paid_method: string;
          paid_minor: number;
          paid_on: string;
          payment_id: string;
        }[];
      };
      commission_paid: { Args: { p_employee: string; p_period: string }; Returns: number };
      company_details: { Args: Record<PropertyKey, never>; Returns: Json };
      compliance_readiness: { Args: { p_business: string }; Returns: number };
      compliance_status: {
        Args: { p_business: string };
        Returns: {
          branch_id: string;
          days_left: number;
          doc_type: string;
          document_id: string;
          employee_id: string;
          evidence_path: string;
          expires_on: string;
          holder_name: string;
          holder_type: string;
          issued_on: string;
          number: string;
          reminder_days: number;
          renewal_cost_minor: number;
          required: boolean;
          slot_key: string;
          status: string;
          version: number;
        }[];
      };
      compliance_template: {
        Args: { p_business: string };
        Returns: {
          doc_type: string;
          holder_type: string;
        }[];
      };
      configure_push: { Args: { p_anon_key: string; p_project_url: string }; Returns: undefined };
      confirm_my_email: { Args: Record<PropertyKey, never>; Returns: Json };
      consents_of: { Args: { p_user: string }; Returns: Json };
      control_defaults: { Args: { p_currency: string }; Returns: Json };
      convert_rough: { Args: { p_from: string; p_minor: number; p_to: string }; Returns: number };
      country_change_allowed: { Args: { p_business: string }; Returns: boolean };
      create_appointment: { Args: { p: Json }; Returns: string };
      create_branch: { Args: { p: Json }; Returns: string };
      create_business: { Args: { p: Json }; Returns: Json };
      create_sale: { Args: { p: Json }; Returns: Json };
      currency_decimals: { Args: { p_currency: string }; Returns: number };
      current_lower_countries: {
        Args: Record<PropertyKey, never>;
        Returns: {
          country_code: string;
          dial_code: string;
        }[];
      };
      current_member_id: { Args: { p_business: string }; Returns: string };
      current_plan_prices: {
        Args: Record<PropertyKey, never>;
        Returns: {
          branch_minor: number;
          included_people: number;
          months: number;
          person_minor: number;
          plan: string;
          price_list: string;
        }[];
      };
      current_prices: {
        Args: Record<PropertyKey, never>;
        Returns: {
          branch_minor: number;
          currency: string;
          login_minor: number;
          months: number;
        }[];
      };
      customer_balances: { Args: { p_branch: string; p_customer: string }; Returns: Json };
      customer_benefits: { Args: { p_branch: string; p_customer: string }; Returns: Json };
      customer_by_number: { Args: { p_branch: string; p_number: number }; Returns: string };
      customer_card: {
        Args: { p_branch: string; p_customer: string; p_new?: boolean };
        Returns: string;
      };
      customer_gift_balance: { Args: { p_customer: string }; Returns: number };
      customer_has_prepaid: { Args: { p_customer: string; p_date: string }; Returns: boolean };
      customer_may_change: {
        Args: { a: Database['public']['Tables']['appointments']['Row'] };
        Returns: boolean;
      };
      customer_flags_of: { Args: { p_branch: string; p_ids: string[] }; Returns: Json };
      customer_member_status: { Args: { p_branch: string; p_ids: string[] }; Returns: Json };
      customer_no: { Args: { p_number: number }; Returns: string };
      customer_now: { Args: { p_business: string; p_customer: string }; Returns: string };
      customer_numbers: { Args: { p_branch: string; p_ids: string[] }; Returns: Json };
      customer_phones_add_country_code: { Args: Record<PropertyKey, never>; Returns: number };
      customers_with_phone: {
        Args: { p_branch: string; p_except?: string; p_phone: string };
        Returns: Json;
      };
      dashboard_today: { Args: { p_branch: string }; Returns: Json };
      data_settings: { Args: Record<PropertyKey, never>; Returns: Json };
      day_end_on: { Args: { p_branch: string; p_date: string }; Returns: number };
      day_minute: { Args: { p_at: string; p_branch: string }; Returns: number };
      day_starts_at: { Args: { p_branch: string; p_date: string }; Returns: string };
      days_employed: {
        Args: { e: Database['public']['Tables']['employees']['Row']; p_period: string };
        Returns: number;
      };
      decide_leave: {
        Args: { p_approve: boolean; p_id: string; p_note?: string; p_pay?: string };
        Returns: Json;
      };
      default_sac: { Args: { p_category: string; p_name: string }; Returns: string };
      delete_account_data: { Args: { p_user: string }; Returns: Json };
      delete_area: { Args: { p_id: string }; Returns: undefined };
      drop_customer_flag: { Args: { p_branch: string; p_customer: string; p_kind: string }; Returns: undefined };
      delete_customer: {
        Args: { p_branch: string; p_customer: string; p_reason: string };
        Returns: undefined;
      };
      delete_membership: { Args: { p_id: string }; Returns: Json };
      delete_package: { Args: { p_id: string }; Returns: Json };
      delete_service: { Args: { p_id: string }; Returns: undefined };
      deletion_due_at: {
        Args: { d: Database['public']['Tables']['account_deletions']['Row'] };
        Returns: string;
      };
      did_line: { Args: { p_line: string; p_member: string }; Returns: boolean };
      dismiss_refund_request: { Args: { p_id: string; p_note: string }; Returns: undefined };
      dispatch_fx_rates: { Args: Record<PropertyKey, never>; Returns: number };
      dispatch_plan_alerts: { Args: Record<PropertyKey, never>; Returns: number };
      dispatch_push: { Args: Record<PropertyKey, never>; Returns: number };
      dispatch_support_assistant: { Args: Record<PropertyKey, never>; Returns: number };
      distance_m: {
        Args: { p_lat1: number; p_lat2: number; p_lng1: number; p_lng2: number };
        Returns: number;
      };
      doc_label: { Args: { p_type: string }; Returns: string };
      drawer_cash: { Args: { p_branch: string }; Returns: number };
      drawer_cash_on: { Args: { p_branch: string; p_date: string }; Returns: number };
      console_check_code: { Args: { p_code: string; p_factor?: string }; Returns: string };
      console_allow: { Args: { p_what: string }; Returns: undefined };
      console_door: { Args: never; Returns: Json };
      console_new_codes: { Args: never; Returns: string[] };
      console_use_backup_code: { Args: { p_code: string }; Returns: string };
      email_confirmed: { Args: { p_user: string }; Returns: boolean };
      email_ok: { Args: { p: string }; Returns: boolean };
      employee_has_history: { Args: { p_id: string }; Returns: boolean };
      end_alerts: {
        Args: { p_entity_id: string; p_entity_type: string; p_types: string[] };
        Returns: undefined;
      };
      end_pet_bath: { Args: { p_id: string }; Returns: undefined };
      end_special: {
        Args: { p_today: string; s: Database['public']['Tables']['special_hours']['Row'] };
        Returns: undefined;
      };
      expected_cash: { Args: { p_branch: string; p_date?: string }; Returns: number };
      expire_customer_packages: { Args: Record<PropertyKey, never>; Returns: number };
      export_files: {
        Args: Record<PropertyKey, never>;
        Returns: {
          file: string;
          fk: string;
          parent: string;
          sort: string;
        }[];
      };
      extend_package: { Args: { p: Json }; Returns: undefined };
      finish_account_deletion: { Args: { p_user: string }; Returns: undefined };
      first_plan: { Args: { p_business: string }; Returns: string };
      first_week_hours: {
        Args: {
          p_branch: string;
          p_business: string;
          p_day_end: number;
          p_member: string;
          p_week: Json;
        };
        Returns: undefined;
      };
      fix_clock_out: {
        Args: { p_at: string; p_attendance: string; p_reason?: string };
        Returns: Json;
      };
      fix_stock_difference: { Args: { p_business: string }; Returns: number };
      fmt_money: { Args: { p_currency?: string; p_minor: number }; Returns: string };
      forget_addresses: { Args: { p_customer: string }; Returns: undefined };
      forget_pets: { Args: { p_customer: string }; Returns: undefined };
      format_receipt_no: {
        Args: {
          p_country: string;
          p_period: string;
          p_prefix: string;
          p_seq: number;
          p_series: string;
        };
        Returns: string;
      };
      free_room: {
        Args: { p_at: string; p_branch: string; p_except?: string; p_minutes: number };
        Returns: string;
      };
      fx_latest: {
        Args: Record<PropertyKey, never>;
        Returns: {
          currency: string;
          day: string;
          per_usd: number;
          source: string;
        }[];
      };
      fx_rates_due: { Args: Record<PropertyKey, never>; Returns: boolean };
      generate_payroll: { Args: { p_business: string; p_period: string }; Returns: string };
      gets_online_booking_alerts: { Args: { p_branch: string }; Returns: boolean };
      my_alerts: {
        Args: { p_member: string; p_kind?: string; p_before?: string; p_before_id?: string };
        Returns: {
          id: string; type: string; title: string; body: string; data: Json; entity_type: string | null; entity_id: string | null;
          read_at: string | null; created_at: string; booking: boolean; service: string | null; state: string | null;
        }[];
      };
      my_unread_alerts: { Args: { p_member: string }; Returns: Json };
      finish_alerts: { Args: { p_not_started?: string[]; p_tried: string[] }; Returns: Json };
      give_up_alerts: { Args: Record<PropertyKey, never>; Returns: number };
      gift_card_balance: { Args: { p_branch: string; p_code: string }; Returns: Json };
      gift_card_extend: {
        Args: { p_card: string; p_reason: string; p_until: string | null };
        Returns: undefined;
      };
      gift_card_find: { Args: { p_business: string; p_code: string }; Returns: string };
      gift_card_new_code: { Args: { p_card: string; p_reason: string }; Returns: Json };
      give_deposit_back: {
        Args: {
          a: Database['public']['Tables']['appointments']['Row'];
          m: Database['public']['Tables']['members']['Row'];
          p_approval: string;
          p_reason: string;
        };
        Returns: undefined;
      };
      google_review_link: { Args: { p_url: string }; Returns: string };
      group_free_times: {
        Args: {
          p_branch: string;
          p_date: string;
          p_how: string;
          p_lengths: number[];
          p_staff: string[];
        };
        Returns: {
          slot: string;
          starts_at: string;
        }[];
      };
      group_has_no_show: {
        Args: { a: Database['public']['Tables']['appointments']['Row'] };
        Returns: boolean;
      };
      group_move_times: {
        Args: { p_date: string; p_group: string };
        Returns: {
          slot: string;
          starts_at: string;
        }[];
      };
      group_no_show: {
        Args: {
          p_approval?: string;
          p_group: string;
          p_reason?: string;
          p_refund_deposit?: boolean;
        };
        Returns: undefined;
      };
      group_slots: {
        Args: {
          p_branch: string;
          p_date: string;
          p_group?: string;
          p_how: string;
          p_lengths: number[];
          p_staff: string[];
        };
        Returns: {
          slot: string;
          starts_at: string;
        }[];
      };
      group_times: {
        Args: { p_date: string; p_group: string };
        Returns: {
          slot: string;
          starts_at: string;
        }[];
      };
      guess_tax_category: { Args: { p_category: string; p_name: string }; Returns: string };
      guest_booking_times: {
        Args: { p: Json };
        Returns: {
          slot: string;
          starts_at: string;
        }[];
      };
      guest_group: { Args: { p_group: string }; Returns: Json };
      had_stock: { Args: { p_branch: string; p_item: string }; Returns: boolean };
      hand_in_cash: { Args: { p_branch: string; p_ids: string[] }; Returns: Json };
      has_pin: { Args: { p_business: string }; Returns: boolean };
      has_role: {
        Args: { p_business: string; p_roles: Database['public']['Enums']['member_role'][] };
        Returns: boolean;
      };
      help_ask_feature: { Args: { p_business: string; p_feature: string }; Returns: boolean };
      help_getting_started: { Args: { p_branch: string }; Returns: Json };
      help_mask: { Args: { p: string }; Returns: string };
      help_member_role: { Args: { p_business: string }; Returns: string };
      help_miss: {
        Args: { p_business: string; p_language: string; p_question: string; p_source: string };
        Returns: undefined;
      };
      help_rate: {
        Args: {
          p_article: string;
          p_business: string;
          p_helped: boolean;
          p_language: string;
          p_message?: string;
        };
        Returns: undefined;
      };
      help_saved_used: { Args: { p_reply: string }; Returns: undefined };
      help_setup_checks: { Args: { p_branch: string }; Returns: string[] };
      help_setup_checks_chat: { Args: { p_thread: string }; Returns: string[] };
      help_setup_checks_for: { Args: { p_branch: string; p_role: string }; Returns: string[] };
      home_asked: { Args: { p: Json }; Returns: boolean };
      home_on: { Args: { p_branch: string }; Returns: boolean };
      home_travel_min: { Args: { p_branch: string }; Returns: number };
      home_visits_on: {
        Args: { p_branch: string; p_date?: string; p_employee?: string };
        Returns: Json;
      };
      hours_ahead: { Args: { p_branch: string; p_days: number }; Returns: Json };
      hours_bookings: {
        Args: { p_branch: string };
        Returns: {
          customer_name: string;
          duration_min: number;
          has_phone: boolean;
          id: string;
          reason: string;
          scheduled_at: string;
          staff_name: string;
          told_at: string;
        }[];
      };
      hours_changed: {
        Args: { p_branch: string; p_started: string; p_today: string };
        Returns: undefined;
      };
      hours_json: { Args: { p: unknown }; Returns: Json };
      hours_known: { Args: { p_branch: string; p_date: string }; Returns: boolean };
      hours_problem: {
        Args: { p_at: string; p_branch: string; p_employee: string; p_minutes: number };
        Returns: string;
      };
      hours_ranges: { Args: { p: Json }; Returns: unknown };
      hours_text: { Args: { p: Json }; Returns: string };
      hygiene_items: { Args: Record<PropertyKey, never>; Returns: string[] };
      import_actor: {
        Args: { p_branch: string; p_request: string };
        Returns: Record<string, unknown>;
      };
      import_balance_lists: { Args: { p_branch: string }; Returns: Json };
      import_booking: {
        Args: {
          i: Database['public']['Tables']['imports']['Row'];
          p_member: string;
          p_row: number;
          r: Json;
        };
        Returns: Json;
      };
      import_clash: {
        Args: { p_at: string; p_branch: string; p_employee: string; p_minutes: number };
        Returns: string;
      };
      import_customer: {
        Args: {
          i: Database['public']['Tables']['imports']['Row'];
          p_member: string;
          p_row: number;
          r: Json;
        };
        Returns: Json;
      };
      import_date: { Args: { p: string }; Returns: string };
      import_finish: { Args: { p_import: string }; Returns: Json };
      import_gift_card: {
        Args: {
          i: Database['public']['Tables']['imports']['Row'];
          p_member: string;
          p_row: number;
          r: Json;
        };
        Returns: Json;
      };
      import_kept: {
        Args: { p_import: string };
        Returns: {
          kind: string;
          name: string;
          reason: string;
          record_id: string;
        }[];
      };
      import_lists: { Args: { p_branch: string; p_request?: string }; Returns: Json };
      import_mark: { Args: { p_id: string; p_table: string }; Returns: string };
      import_match: {
        Args: { p_business: string; p_email: string; p_name: string; p_phone: string };
        Returns: {
          customer_id: string;
          customer_name: string;
          found: string;
        }[];
      };
      import_options: {
        Args: { p: Json; p_branch: string; p_kind: string; p_mark: string; p_request: string };
        Returns: Json;
      };
      import_package: {
        Args: {
          i: Database['public']['Tables']['imports']['Row'];
          p_member: string;
          p_row: number;
          r: Json;
        };
        Returns: Json;
      };
      import_preview: { Args: { p: Json; p_rows: Json }; Returns: Json };
      import_rows_add: { Args: { p_import: string; p_rows: Json }; Returns: Json };
      import_run: {
        Args: { i: Database['public']['Tables']['imports']['Row']; p_member: string; p_rows: Json };
        Returns: Json;
      };
      import_service: {
        Args: { i: Database['public']['Tables']['imports']['Row']; p_row: number; r: Json };
        Returns: Json;
      };
      import_start: { Args: { p: Json }; Returns: Json };
      import_stock: {
        Args: {
          i: Database['public']['Tables']['imports']['Row'];
          p_member: string;
          p_row: number;
          r: Json;
        };
        Returns: Json;
      };
      import_tell: {
        Args: { i: Database['public']['Tables']['imports']['Row'] };
        Returns: undefined;
      };
      import_undo: { Args: { p_import: string }; Returns: Json };
      imports_nightly: { Args: Record<PropertyKey, never>; Returns: undefined };
      in_my_branches: { Args: { p_branch: string }; Returns: boolean };
      inside_shape: { Args: { p_lat: number; p_lng: number; p_points: Json }; Returns: boolean };
      inventory_levels: {
        Args: { p_branch: string };
        Returns: {
          active: boolean;
          assigned_to: string;
          avg_unit_cost_minor: number;
          condition: string;
          item_id: string;
          kind: Database['public']['Enums']['item_kind'];
          last_movement_at: string;
          location: string;
          low: boolean;
          montaji_reg_no: string;
          movements_30d: number;
          name: string;
          next_service_date: string;
          qty: number;
          reorder_level: number;
          sell_price_minor: number;
          unit: string;
          value_minor: number;
        }[];
      };
      invoice_buyer: { Args: { p_business: string }; Returns: Json };
      invoice_json: { Args: { p_id: string }; Returns: Json };
      invoice_seller: { Args: Record<PropertyKey, never>; Returns: Json };
      is_home_visit: { Args: { p_appointment: string }; Returns: boolean };
      is_member: { Args: { p_business: string }; Returns: boolean };
      is_platform_admin: { Args: Record<PropertyKey, never>; Returns: boolean };
      is_service_done: {
        Args: {
          p_employee: string;
          p_kind: Database['public']['Enums']['sale_line_kind'];
          p_returned?: string;
        };
        Returns: boolean;
      };
      is_test_account: { Args: { p_user: string }; Returns: boolean };
      is_test_salon: { Args: { p_business: string }; Returns: boolean };
      issue_plan_invoice: { Args: { p_event: string }; Returns: string };
      issue_tax_invoice: { Args: { p: Json }; Returns: Json };
      jsonb_scrub: { Args: { p: Json; p_new: string; p_old: string }; Returns: Json };
      keep_group_deposit: {
        Args: { a: Database['public']['Tables']['appointments']['Row'] };
        Returns: {
          bath_ended_at: string | null;
          bath_min: number | null;
          bath_started_at: string | null;
          bather_any: boolean;
          bather_id: string | null;
          booking_token: string | null;
          branch_id: string;
          business_date: string;
          business_id: string;
          cancel_reason: string | null;
          cancelled_by: string | null;
          checked_in_at: string | null;
          completed_at: string | null;
          created_at: string;
          created_by: string | null;
          customer_id: string | null;
          customer_name: string | null;
          deposit_method: Database['public']['Enums']['payment_method'] | null;
          deposit_minor: number;
          deposit_status: Database['public']['Enums']['deposit_status'];
          duration_min: number;
          employee_id: string | null;
          groom_started_at: string | null;
          groomer_any: boolean;
          group_id: string | null;
          id: string;
          import_id: string | null;
          language: string | null;
          let_in_by: string | null;
          let_in_reason: string | null;
          notes: string | null;
          pet_coat: string | null;
          pet_id: string | null;
          pet_size: string | null;
          picked_up_at: string | null;
          ready_at: string | null;
          room_id: string | null;
          sale_id: string | null;
          scheduled_at: string;
          source: Database['public']['Enums']['appointment_source'];
          started_at: string | null;
          status: Database['public']['Enums']['appointment_status'];
          updated_at: string;
          wait_notified_at: string | null;
        };
        SetofOptions: {
          from: 'appointments';
          to: 'appointments';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      keeps_old_price: { Args: { p_business: string }; Returns: boolean };
      late_bath: { Args: { p_id: string }; Returns: Json };
      late_baths: { Args: { p_branch: string }; Returns: Json };
      leave_alert_data: {
        Args: { l: Database['public']['Tables']['leaves']['Row'] };
        Returns: Json;
      };
      leave_balances: {
        Args: { p_employee: string; p_on?: string };
        Returns: {
          active: boolean;
          adjust: number;
          allowance: number;
          counts: string;
          key: string;
          leave_type_id: string;
          name: string;
          pay: string;
          remaining: number;
          requested: number;
          used: number;
          year_from: string;
          year_to: string;
        }[];
      };
      leave_bookings: {
        Args: { p_id: string };
        Returns: {
          appointment_id: string;
          customer_name: string;
          duration_min: number;
          scheduled_at: string;
          status: string;
        }[];
      };
      leave_checked: {
        Args: {
          e: Database['public']['Tables']['employees']['Row'];
          p_end: string;
          p_except: string;
          p_half: string;
          p_start: string;
          p_type: string;
        };
        Returns: {
          active: boolean;
          business_id: string;
          counts: string;
          created_at: string;
          id: string;
          key: string | null;
          name: string | null;
          pay: string;
          sort: number;
        };
        SetofOptions: {
          from: '*';
          to: 'leave_types';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      leave_day: {
        Args: { p_branch: string; p_date: string };
        Returns: {
          employee_id: string;
          leave: string;
          split_min: number;
        }[];
      };
      leave_days: {
        Args: {
          l: Database['public']['Tables']['leaves']['Row'];
          p_counts: string;
          p_from: string;
          p_to: string;
        };
        Returns: number;
      };
      leave_manager: {
        Args: { e: Database['public']['Tables']['employees']['Row'] };
        Returns: {
          active: boolean;
          business_id: string;
          created_at: string;
          default_branch_id: string | null;
          display_name: string;
          id: string;
          phone: string | null;
          role: Database['public']['Enums']['member_role'];
          user_id: string;
          username: string | null;
        };
        SetofOptions: {
          from: 'employees';
          to: 'members';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      leave_on: { Args: { p_date: string; p_employee: string }; Returns: string };
      leave_pay_locked: {
        Args: { p_business: string; p_from: string; p_to: string };
        Returns: boolean;
      };
      leave_quarters: {
        Args: { e: Database['public']['Tables']['employees']['Row']; p_period: string };
        Returns: number;
      };
      leave_split: { Args: { p_date: string; p_employee: string }; Returns: number };
      leave_type_label: {
        Args: { t: Database['public']['Tables']['leave_types']['Row'] };
        Returns: string;
      };
      leave_year: { Args: { p_employee: string; p_on: string }; Returns: Record<string, unknown> };
      let_pet_in: {
        Args: {
          a: Database['public']['Tables']['appointments']['Row'];
          m: Database['public']['Tables']['members']['Row'];
          p_reason: string;
        };
        Returns: undefined;
      };
      link_customer: { Args: { p_token: string }; Returns: string };
      log_access: { Args: { p_device: string; p_event: string }; Returns: undefined };
      log_approval: {
        Args: {
          p_action: string;
          p_amount: number;
          p_branch: string;
          p_details?: Json;
          p_limit: number;
          p_member: string;
          p_reason: string;
          p_ref_id: string;
          p_ref_type: string;
        };
        Returns: string;
      };
      log_booking_message: {
        Args: { p_id: string; p_kind: string; p_language: string };
        Returns: Json;
      };
      log_health: {
        Args: {
          p_detail: string;
          p_kind: string;
          p_ok: boolean;
          p_refused?: string;
          p_source?: string;
        };
        Returns: undefined;
      };
      log_vaccination_message: { Args: { p_id: string }; Returns: string };
      login_admin_for: { Args: { p_target: string; p_user: string }; Returns: string };
      login_last_sign_in: { Args: { p_member: string }; Returns: string };
      loyalty_balance: {
        Args: { p_customer: string; p_date: string; p_write?: boolean };
        Returns: Record<string, unknown>;
      };
      loyalty_kept: {
        Args: { p_refunded: number; p_sale: string };
        Returns: Record<string, unknown>;
      };
      loyalty_refund_takeback: {
        Args: {
          p_branch: string;
          p_date: string;
          p_member: string;
          p_refund: string;
          p_sale: string;
        };
        Returns: undefined;
      };
      mark_commission_paid: {
        Args: { p_employee: string; p_method: string; p_period: string };
        Returns: Json;
      };
      cancel_started_visit: { Args: { p_id: string; p_reason: string }; Returns: undefined };
      complete_without_bill: { Args: { p_id: string; p_reason: string }; Returns: undefined };
      mark_no_show: {
        Args: { p_approval?: string; p_id: string; p_reason?: string; p_refund_deposit?: boolean };
        Returns: undefined;
      };
      mark_notifications_read: { Args: { p_ids?: string[] }; Returns: number };
      mark_pets_reminded: {
        Args: { p_all?: boolean; p_branch: string; p_customer: string; p_undo?: boolean };
        Returns: number;
      };
      mark_services_checked: { Args: { p_business: string }; Returns: undefined };
      may_add_import_file: { Args: { p_path: string }; Returns: boolean };
      may_read_import_file: { Args: { p_path: string }; Returns: boolean };
      membership_held_until: { Args: { p_date: string; p_id: string }; Returns: string };
      membership_json: { Args: { p_id: string }; Returns: Json };
      membership_pause_days: { Args: { p_id: string; p_year: number }; Returns: number };
      membership_state: {
        Args: { p_date: string; p_id: string };
        Returns: Record<string, unknown>;
      };
      mark_wps_sent: { Args: { p_line: string; p_sent: boolean }; Returns: undefined };
      old_papers: { Args: { p_business: string }; Returns: Json };
      remove_old_allergy: { Args: { p_branch: string; p_customer: string }; Returns: undefined };
      set_offers: { Args: { p_branch: string; p_customer: string; p_yes: boolean }; Returns: undefined };
      merge_customers: {
        Args: { p_branch: string; p_drop: string; p_keep: string };
        Returns: Json;
      };
      merge_duplicate_employees: { Args: Record<PropertyKey, never>; Returns: number };
      method_account: {
        Args: { p_method: Database['public']['Enums']['payment_method'] };
        Returns: string;
      };
      mode_uses_rooms: {
        Args: { p_mode: Database['public']['Enums']['salon_mode'] };
        Returns: boolean;
      };
      month_bounds: { Args: { p_month: string }; Returns: Record<string, unknown> };
      move_appointment: {
        Args: {
          p_at: string;
          p_bather?: string;
          p_employee?: string;
          p_id: string;
          p_room?: string;
        };
        Returns: undefined;
      };
      move_group: { Args: { p_at: string; p_group: string }; Returns: undefined };
      move_slots: {
        Args: { p_bather?: string; p_date: string; p_employee?: string; p_id: string };
        Returns: {
          available: boolean;
          slot: string;
          starts_at: string;
        }[];
      };
      move_split: {
        Args: { p_at: string; p_bather: string; p_employee: string; p_id: string };
        Returns: undefined;
      };
      move_stock: {
        Args: {
          p_actor: string;
          p_branch: string;
          p_business: string;
          p_client_ref?: string;
          p_delta: number;
          p_item: string;
          p_note: string;
          p_reason: Database['public']['Enums']['stock_reason'];
          p_ref_id: string;
          p_ref_type: string;
        };
        Returns: Record<string, unknown>;
      };
      move_wants: {
        Args: {
          a: Database['public']['Tables']['appointments']['Row'];
          p_bather: string;
          p_employee: string;
        };
        Returns: Json;
      };
      my_branch_ids: { Args: Record<PropertyKey, never>; Returns: string[] };
      my_branch_member_ids: { Args: Record<PropertyKey, never>; Returns: string[] };
      my_business_ids: {
        Args: { p_roles: Database['public']['Enums']['member_role'][] };
        Returns: string[];
      };
      my_business_ids_at: { Args: { p_capability: string; p_level: string }; Returns: string[] };
      my_business_ids_can: { Args: { p_capability: string }; Returns: string[] };
      my_client_ids: { Args: { p_member: string }; Returns: string[] };
      my_clients: {
        Args: { p_branch: string; p_search?: string };
        Returns: {
          id: string;
          last_visit_at: string;
          name: string;
          phone: string;
          preferences: string;
          risk_flags: string[];
          visit_count: number;
        }[];
      };
      legal_dates: { Args: Record<PropertyKey, never>; Returns: Json };
      my_consents: { Args: Record<PropertyKey, never>; Returns: Json };
      my_employee_ids: { Args: Record<PropertyKey, never>; Returns: string[] };
      my_invoices: { Args: { p_business: string }; Returns: Json };
      my_pet_ids: { Args: Record<PropertyKey, never>; Returns: string[] };
      name_sale_tip: { Args: { p_employee: string; p_sale: string }; Returns: undefined };
      new_booking_token: { Args: Record<PropertyKey, never>; Returns: string };
      new_gift_card_code: { Args: { p_business: string }; Returns: string };
      next_receipt_no: {
        Args: { p_branch: string; p_date: string; p_series: string };
        Returns: string;
      };
      no_closing_needed: { Args: { p_branch: string; p_date: string }; Returns: boolean };
      no_salon_account: {
        Args: { p_user: string };
        Returns: unknown;
        SetofOptions: {
          from: '*';
          to: 'users';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      normalize_phone: { Args: { p_country: string; p_phone: string }; Returns: string };
      note_email_confirmed: { Args: { p_how: string; p_user: string }; Returns: undefined };
      notify: {
        Args: {
          p_body: string;
          p_branch: string;
          p_business: string;
          p_data?: Json;
          p_dedupe?: string;
          p_entity_id?: string;
          p_entity_type?: string;
          p_expires?: string;
          p_or_owner?: boolean;
          p_roles: Database['public']['Enums']['member_role'][];
          p_skip_actor?: boolean;
          p_title: string;
          p_type: string;
        };
        Returns: number;
      };
      nothing_to_avoid: { Args: { p_branch: string; p_customer: string }; Returns: undefined };
      notify_bills_due: { Args: { p_now?: string }; Returns: number };
      notify_documents_due: { Args: { p_today?: string }; Returns: number };
      notify_long_waits: { Args: { p_now?: string }; Returns: number };
      notify_member: {
        Args: {
          p_body: string;
          p_branch: string;
          p_data: Json;
          p_dedupe: string;
          p_entity_id: string;
          p_entity_type: string;
          p_expires: string;
          p_member: string;
          p_title: string;
          p_type: string;
        };
        Returns: number;
      };
      notify_missed_clock_outs: { Args: { p_now?: string }; Returns: number };
      notify_month_ready: { Args: { p_now?: string }; Returns: number };
      notify_online: {
        Args: {
          p_body: string;
          p_branch: string;
          p_business: string;
          p_data: Json;
          p_dedupe: string;
          p_entity_id: string;
          p_expires: string;
          p_stylist: string;
          p_title: string;
          p_type: string;
        };
        Returns: number;
      };
      notify_pets_due: { Args: { p_now?: string }; Returns: number };
      notify_trials_ending: { Args: { p_now?: string }; Returns: number };
      notify_vaccinations_due: { Args: { p_now?: string }; Returns: number };
      on_break_now: { Args: { p_at?: string; p_branch: string }; Returns: boolean };
      on_leave: {
        Args: { p_date: string; p_employee: string; p_from: number; p_to: number };
        Returns: boolean;
      };
      online_booking_recipients: {
        Args: { p_branch: string; p_stylist: string };
        Returns: string[];
      };
      open_dates: { Args: { p_branch: string }; Returns: Json };
      open_hours: { Args: { p_branch: string; p_date: string }; Returns: unknown };
      own_day_rules: { Args: { p_branch: string }; Returns: boolean };
      owner_control: { Args: { p_branch: string }; Returns: Json };
      package_json: { Args: { p_id: string }; Returns: Json };
      package_valid_until: { Args: { p_from: string; p_months: number }; Returns: string };
      paid_from_account: {
        Args: { p_method: Database['public']['Enums']['payment_method'] };
        Returns: string;
      };
      pause_membership: { Args: { p: Json }; Returns: Json };
      pay_extras: { Args: { p_employee: string; p_period: string }; Returns: Json };
      pay_payroll_line: {
        Args: { p_line: string; p_method: string; p_paid_on?: string };
        Returns: undefined;
      };
      pay_supplier: { Args: { p: Json }; Returns: Json };
      pay_tips: { Args: { p: Json }; Returns: Json };
      payment_counted: { Args: { p_business: string; p_event: string }; Returns: boolean };
      payment_refunded: { Args: { p_event: string }; Returns: number };
      payroll_changes: { Args: { p_run: string }; Returns: Json };
      payroll_figures: {
        Args: { p_business: string; p_period: string };
        Returns: {
          advances_minor: number;
          base_minor: number;
          bonus_minor: number;
          branch_id: string;
          commission_minor: number;
          days_employed: number;
          days_in_month: number;
          deductions_minor: number;
          employee_id: string;
          leave_minor: number;
          net_minor: number;
          wps_status: string;
        }[];
      };
      payroll_stale: { Args: { p_run: string }; Returns: boolean };
      payslip_details: { Args: { p_line: string }; Returns: Json };
      period_list: {
        Args: { p_business: string };
        Returns: {
          closed_at: string;
          closed_by: string;
          entries: number;
          month: string;
          status: string;
        }[];
      };
      person_clash: {
        Args: {
          a: Database['public']['Tables']['appointments']['Row'];
          p_employee: string;
          p_minutes: number;
          p_off: number;
        };
        Returns: string;
      };
      pet_booking_times: {
        Args: { p: Json };
        Returns: {
          people: Json;
          slot: string;
          starts_at: string;
        }[];
      };
      pet_day: {
        Args: { p_branch: string; p_date: string; p_day_off?: string[]; p_skip?: string[] };
        Returns: Record<string, unknown>;
      };
      pet_editor: {
        Args: { p_business: string; p_customer: string };
        Returns: {
          active: boolean;
          business_id: string;
          created_at: string;
          default_branch_id: string | null;
          display_name: string;
          id: string;
          phone: string | null;
          role: Database['public']['Enums']['member_role'];
          user_id: string;
          username: string | null;
        };
        SetofOptions: {
          from: '*';
          to: 'members';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      pet_fit: {
        Args: {
          p_bathers: boolean[];
          p_free: unknown[];
          p_ids: string[];
          p_load: number[];
          p_min: number;
          p_open: unknown;
          p_pets: Json;
          p_waiting: unknown[];
        };
        Returns: Json;
      };
      pet_gone: { Args: { p_gone: boolean; p_pet: string }; Returns: undefined };
      pet_group_step: { Args: { p_id: string; p_step: string }; Returns: Json };
      pet_home_slots: {
        Args: {
          p_branch: string;
          p_date: string;
          p_employee: string;
          p_group?: string;
          p_minutes: number;
          p_travel: number;
        };
        Returns: {
          slot: string;
          starts_at: string;
        }[];
      };
      pet_length: {
        Args: {
          p_business: string;
          p_coat: string;
          p_home?: boolean;
          p_services: string[];
          p_size: string;
        };
        Returns: number;
      };
      pet_lengths: {
        Args: { p_business: string; p_home?: boolean; p_pets: Json };
        Returns: number[];
      };
      pet_page_json: { Args: { p_business: string }; Returns: Json };
      pet_parts: {
        Args: {
          p_business: string;
          p_coat: string;
          p_home?: boolean;
          p_services: string[];
          p_size: string;
        };
        Returns: {
          bath_min: number;
          minutes: number;
        }[];
      };
      pet_picked_up: { Args: { p_id: string; p_undo?: boolean }; Returns: undefined };
      pet_place: {
        Args: {
          p_at: string;
          p_branch: string;
          p_day_off?: string[];
          p_pets: Json;
          p_skip?: string[];
        };
        Returns: Json;
      };
      pet_price: {
        Args: { p_coat: string; p_home?: boolean; p_service: string; p_size: string };
        Returns: {
          minutes: number;
          price_minor: number;
        }[];
      };
      pet_prices_json: { Args: { p_service: string }; Returns: Json };
      pet_quote: {
        Args: {
          p_branch: string;
          p_coat: string;
          p_home?: boolean;
          p_services: string[];
          p_size: string;
        };
        Returns: Json;
      };
      pet_ready: { Args: { p_id: string; p_undo?: boolean }; Returns: undefined };
      pet_settings_of: {
        Args: { p_business: string };
        Returns: {
          business_id: string;
          large_max_g: number;
          medium_max_g: number;
          rebook_days: number;
          required_cat: string[];
          required_dog: string[];
          small_max_g: number;
          updated_at: string;
          vaccination_block: boolean;
          vaccinations_chosen: boolean;
          weight_unit: string;
        };
        SetofOptions: {
          from: '*';
          to: 'pet_settings';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      pet_size_for: { Args: { p_business: string; p_weight_g: number }; Returns: string };
      pet_size_preview: { Args: { p_coat: string; p_id: string; p_size: string }; Returns: Json };
      pet_times: {
        Args: {
          p_branch: string;
          p_date: string;
          p_day_off?: string[];
          p_pets: Json;
          p_skip?: string[];
        };
        Returns: {
          people: Json;
          slot: string;
          starts_at: string;
        }[];
      };
      pet_vaccination_state: { Args: { p_on: string; p_pet: string }; Returns: Json };
      pet_visits: {
        Args: { p_branch: string; p_customer: string };
        Returns: {
          business_date: string;
          pet_id: string;
          sale_id: string;
          services: string[];
          staff_name: string;
        }[];
      };
      pet_wants: {
        Args: {
          p_at?: string;
          p_business: string;
          p_home?: boolean;
          p_how: string;
          p_known?: boolean;
          p_pets: Json;
        };
        Returns: Json;
      };
      pet_warnings_ok: { Args: { p: string[] }; Returns: boolean };
      pets_due: { Args: { p_all?: boolean; p_branch: string }; Returns: Json };
      pets_due_on: {
        Args: { p_business: string; p_on: string };
        Returns: {
          branch_id: string;
          customer_id: string;
          due_on: string;
          last_on: string;
          pet_id: string;
        }[];
      };
      pets_due_reader: {
        Args: { p_all: boolean; p_branch: string };
        Returns: {
          active: boolean;
          business_id: string;
          created_at: string;
          default_branch_id: string | null;
          display_name: string;
          id: string;
          phone: string | null;
          role: Database['public']['Enums']['member_role'];
          user_id: string;
          username: string | null;
        };
        SetofOptions: {
          from: '*';
          to: 'members';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      pets_json: { Args: { p_customer: string; p_on: string }; Returns: Json };
      pets_split: { Args: { p_branch: string; p_wants: Json }; Returns: boolean };
      phone_group: { Args: { p: string }; Returns: string };
      phone_has_salon: { Args: { p_phone: string }; Returns: boolean };
      phone_or_null: { Args: { p_country: string; p_phone: string }; Returns: string };
      pilot_active_count: { Args: Record<PropertyKey, never>; Returns: number };
      pilot_redeem: { Args: { p_business: string; p_code: string; p_user: string }; Returns: Json };
      pilot_status: { Args: Record<PropertyKey, never>; Returns: Json };
      pin_attempt: { Args: { p_member: string; p_pin: string }; Returns: string };
      pin_ok: { Args: { p_lat: number; p_lng: number }; Returns: boolean };
      plan_active: { Args: { p_business: string }; Returns: boolean };
      plan_apply: {
        Args: { p_business: string; p_credit: number; p_months: number; p_plan: string };
        Returns: Record<string, unknown>;
      };
      plan_branch_lines: { Args: { p_business: string; p_card?: boolean }; Returns: Json };
      plan_branch_people: {
        Args: { p_business: string };
        Returns: {
          branch_id: string;
          name: string;
          ord: number;
          people: number;
        }[];
      };
      plan_choice: {
        Args: { p_business: string; p_months: number; p_plan: string };
        Returns: Record<string, unknown>;
      };
      plan_choice_checked: {
        Args: { p_business: string; p_months: number; p_plan: string };
        Returns: Record<string, unknown>;
      };
      plan_currency: { Args: { p_business: string }; Returns: string };
      plan_end: { Args: { p_anchor: number; p_from: string; p_months: number }; Returns: string };
      plan_event_after: {
        Args: { p_at: string; p_no: number; q_at: string; q_no: number };
        Returns: boolean;
      };
      plan_features_used: { Args: { p_business: string }; Returns: string[] };
      plan_has: { Args: { p_business: string; p_feature: string }; Returns: boolean };
      plan_length_tenths: { Args: { p_months: number }; Returns: number };
      plan_length_total: {
        Args: { p_business: string; p_card?: boolean; p_months: number };
        Returns: number;
      };
      plan_locked: { Args: { p_business: string }; Returns: string[] };
      plan_locks_apply: { Args: Record<PropertyKey, never>; Returns: boolean };
      plan_monthly: { Args: { p_business: string }; Returns: number };
      plan_next_period: {
        Args: { p_business: string; p_months: number };
        Returns: Record<string, unknown>;
      };
      plan_offers: { Args: { p_business: string }; Returns: Json };
      plan_offers_for: { Args: { p_business: string }; Returns: Json };
      plan_phone_state: { Args: { p_business: string }; Returns: string };
      plan_price: { Args: { p_business: string }; Returns: Record<string, unknown> };
      plan_price_country: { Args: { p_business: string }; Returns: string };
      plan_price_list: { Args: { p_business: string; p_plan: string }; Returns: string };
      plan_quote: { Args: { p_business: string }; Returns: Record<string, unknown> };
      plan_quotes: {
        Args: Record<PropertyKey, never>;
        Returns: {
          base_minor: number;
          business_id: string;
          currency: string;
          extra_person_minor: number;
          included_people: number;
          monthly_minor: number;
          people: number;
        }[];
      };
      plan_status: { Args: { p_business: string }; Returns: Json };
      plan_tax_rate: { Args: { p_business: string }; Returns: number };
      plan_total: {
        Args: { p_business: string; p_months: number; p_plan: string };
        Returns: number;
      };
      plan_unused: { Args: { p_business: string; p_from: string }; Returns: number };
      platform_admin_name: { Args: Record<PropertyKey, never>; Returns: string };
      platform_audit_write: {
        Args: {
          p_action: string;
          p_after: Json;
          p_before: Json;
          p_business: string;
          p_subject: string;
        };
        Returns: undefined;
      };
      post_journal: {
        Args: {
          p_actor: string;
          p_branch: string;
          p_business: string;
          p_date: string;
          p_lines: Json;
          p_memo: string;
          p_source_id: string;
          p_source_type: string;
        };
        Returns: string;
      };
      post_purchase_bill: { Args: { p: Json }; Returns: Json };
      post_stock_change: {
        Args: {
          p_actor: string;
          p_branch: string;
          p_business: string;
          p_gain: number;
          p_loss: number;
          p_memo: string;
          p_source: string;
          p_source_id: string;
        };
        Returns: undefined;
      };
      post_stock_recost: {
        Args: {
          p_actor: string;
          p_amount: number;
          p_branch: string;
          p_business: string;
          p_source: string;
          p_source_id: string;
        };
        Returns: undefined;
      };
      prefix_from_name: { Args: { p_name: string }; Returns: string };
      prepaid_at_branch: {
        Args: { p_all: boolean; p_branch: string; p_ids: string[] };
        Returns: boolean;
      };
      prepaid_branches_ok: {
        Args: { p_all: boolean; p_business: string; p_ids: Json };
        Returns: boolean;
      };
      prepaid_counts: { Args: { p_business: string }; Returns: Json };
      prepaid_refund: {
        Args: {
          p_account: string;
          p_approval: string;
          p_branch: string;
          p_key: string;
          p_member: string;
          p_method: Database['public']['Enums']['payment_method'];
          p_package: string;
          p_period: string;
          p_reason: string;
          p_sale: string;
          p_taxes: Json;
          p_value: number;
        };
        Returns: Json;
      };
      prepaid_report: { Args: { p_business: string }; Returns: Json };
      price_delivery: { Args: { p: Json }; Returns: Json };
      price_list: { Args: Record<PropertyKey, never>; Returns: Json };
      price_list_full: { Args: Record<PropertyKey, never>; Returns: Json };
      public_balances: { Args: { p_branch: string; p_customer: string }; Returns: Json };
      public_book: { Args: { p: Json }; Returns: Json };
      public_book_guests: { Args: { p: Json }; Returns: Json };
      public_book_pets: { Args: { p: Json }; Returns: Json };
      public_booking: { Args: { p_token: string }; Returns: Json };
      public_booking_cancel: { Args: { p_token: string }; Returns: undefined };
      public_booking_link: { Args: { p_slug: string }; Returns: string };
      public_booking_move: { Args: { p_at: string; p_token: string }; Returns: Json };
      public_booking_move_slots: {
        Args: { p_date: string; p_token: string };
        Returns: {
          slot: string;
          starts_at: string;
        }[];
      };
      public_booking_page: { Args: { p_slug: string }; Returns: Json };
      public_booking_slots: {
        Args: {
          p_date: string;
          p_employee?: string;
          p_home?: boolean;
          p_services: string[];
          p_slug: string;
        };
        Returns: {
          slot: string;
          starts_at: string;
        }[];
      };
      public_booking_status: { Args: { p_slug: string }; Returns: Json };
      public_booking_times: {
        Args: {
          p_date: string;
          p_employee?: string;
          p_home?: boolean;
          p_options?: string[];
          p_services: string[];
          p_slug: string;
        };
        Returns: {
          slot: string;
          starts_at: string;
        }[];
      };
      public_card: { Args: { p_token: string }; Returns: Json };
      public_gift_card: { Args: { p_token: string }; Returns: Json };
      public_group: { Args: { p_token: string }; Returns: Json };
      public_group_cancel: { Args: { p_booking?: string; p_token: string }; Returns: undefined };
      public_group_move: { Args: { p_at: string; p_token: string }; Returns: Json };
      public_group_times: {
        Args: { p_date: string; p_token: string };
        Returns: {
          slot: string;
          starts_at: string;
        }[];
      };
      public_guest_move: { Args: { p_at: string; p_booking: string; p_token: string }; Returns: Json };
      public_guest_move_times: {
        Args: { p_booking: string; p_date: string; p_token: string };
        Returns: {
          slot: string;
          starts_at: string;
        }[];
      };
      public_guest_times: {
        Args: { p: Json };
        Returns: {
          slot: string;
          starts_at: string;
        }[];
      };
      public_home_quote: {
        Args: {
          p_lat: number;
          p_lng: number;
          p_pets?: Json;
          p_services?: string[];
          p_slug: string;
        };
        Returns: Json;
      };
      public_pet_slots: {
        Args: { p: Json };
        Returns: {
          slot: string;
          starts_at: string;
        }[];
      };
      public_pets: { Args: { p_token: string }; Returns: Json };
      public_prices: { Args: { p_country?: string }; Returns: Json };
      public_receipt: { Args: { p_token: string }; Returns: Json };
      public_report_card: { Args: { p_token: string }; Returns: Json };
      public_remind_me: { Args: { p_auth: string; p_endpoint: string; p_language?: string; p_p256dh: string; p_token: string }; Returns: Json };
      public_remind_off: { Args: { p_endpoint: string; p_token: string }; Returns: undefined };
      public_staff_name: { Args: { p_full: string }; Returns: string };
      public_waitlist_join: { Args: { p: Json }; Returns: Json };
      public_waitlist_leave: { Args: { p_token: string }; Returns: undefined };
      public_wants: { Args: { p: Json; p_business: string }; Returns: Json };
      purchase_no: { Args: { p_number: number }; Returns: string };
      purge_salon: { Args: { p_deletion: string }; Returns: Json };
      receipt_links: { Args: { p_sale: string }; Returns: Json };
      receipt_links_of: { Args: { p_sale: string }; Returns: Json };
      receipt_period: { Args: { p_country: string; p_date: string }; Returns: string };
      receipt_review_link: { Args: { p_sale: string }; Returns: string };
      receive_delivery: { Args: { p: Json }; Returns: Json };
      record_adjustment: { Args: { p: Json }; Returns: Json };
      record_alert_sends: { Args: { p_results: Json }; Returns: undefined };
      record_bank_deposit: {
        Args: { p_banked_on: string; p_closing: string; p_ref?: string };
        Returns: Json;
      };
      record_expense: { Args: { p: Json }; Returns: Json };
      record_stock_count: { Args: { p: Json }; Returns: Json };
      redate_bookings: { Args: { p_branch: string }; Returns: number };
      redeem_pilot_code: { Args: { p_business: string; p_code: string }; Returns: Json };
      refund_loyalty_preview: { Args: { p: Json }; Returns: Json };
      refund_package: { Args: { p: Json }; Returns: Json };
      refund_sale: { Args: { p: Json }; Returns: Json };
      register_push_token: {
        Args: { p_business: string; p_platform: string; p_token: string };
        Returns: undefined;
      };
      register_staff_member: { Args: { p: Json }; Returns: Json };
      register_web_push: {
        Args: {
          p_auth: string;
          p_branch: string;
          p_business: string;
          p_endpoint: string;
          p_label?: string;
          p_language?: string;
          p_p256dh: string;
        };
        Returns: undefined;
      };
      remove_address: { Args: { p_branch: string; p_id: string }; Returns: undefined };
      remove_break: { Args: { p_id: string }; Returns: undefined };
      remove_document_slot: { Args: { p: Json }; Returns: undefined };
      remove_special_hours: { Args: { p_branches: string[]; p_group: string }; Returns: undefined };
      remove_staff: { Args: { p_actor: string; p_employee: string }; Returns: Json };
      remove_vaccination: { Args: { p_id: string }; Returns: undefined };
      rename_business: { Args: { p_business: string; p_name: string }; Returns: undefined };
      reopen_period: {
        Args: { p_business: string; p_month: string; p_reason: string };
        Returns: undefined;
      };
      repeat_dates: { Args: { p: Json }; Returns: Json };
      report_app_error: {
        Args: { p_business?: string; p_message: string; p_screen?: string };
        Returns: undefined;
      };
      report_card: { Args: { p_id: string }; Returns: Json };
      report_card_json: { Args: { p_appointment: string }; Returns: Json };
      report_closing: {
        Args: { p_branch: string; p_month: string };
        Returns: {
          approved_by: string;
          business_date: string;
          counted_by: string;
          counted_minor: number;
          counted_with: string;
          day_state: string;
          expected_minor: number;
          reason: string;
          status: string;
          taken_out_minor: number;
          variance_minor: number;
        }[];
      };
      report_customers: {
        Args: { p_business: string; p_month: string };
        Returns: {
          created_at: string;
          customer_id: string;
          last_visit_at: string;
          month_spent_minor: number;
          month_visits: number;
          name: string;
          phone: string;
          spent_minor: number;
          visits: number;
        }[];
      };
      report_home_visits: {
        Args: { p_branch: string; p_from: string; p_to: string };
        Returns: Json;
      };
      report_leave: {
        Args: { p_branch: string; p_month: string };
        Returns: {
          allowance: number;
          employee_id: string;
          full_name: string;
          key: string;
          leave_type_id: string;
          month_days: number;
          name: string;
          remaining: number;
          unpaid_days: number;
          year_days: number;
        }[];
      };
      report_monthly: { Args: { p_branch: string; p_month: string }; Returns: Json };
      report_no_shows: {
        Args: { p_branch: string; p_month: string };
        Returns: {
          appointment_id: string;
          business_date: string;
          customer_name: string;
          deposit_minor: number;
          deposit_status: string;
          scheduled_at: string;
          services: string;
          staff_name: string;
        }[];
      };
      report_pets: { Args: { p_branch: string; p_month: string }; Returns: Json };
      report_shortages: {
        Args: { p_branch: string; p_month: string };
        Returns: {
          approved_by: string;
          business_date: string;
          counted_by: string;
          reason: string;
          status: string;
          variance_minor: number;
        }[];
      };
      report_staff: {
        Args: { p_branch: string; p_month: string };
        Returns: {
          commission_minor: number;
          days_worked: number;
          employee_id: string;
          full_name: string;
          late_days: number;
          revenue_minor: number;
          sales_minor: number;
          services: number;
          tips_minor: number;
        }[];
      };
      report_stock: {
        Args: { p_branch: string; p_month: string };
        Returns: {
          closing: number;
          item_id: string;
          kind: Database['public']['Enums']['item_kind'];
          name: string;
          opening: number;
          qty_in: number;
          qty_out: number;
          unit: string;
          value_minor: number;
        }[];
      };
      report_tax: {
        Args: { p_branch: string; p_from: string; p_to: string };
        Returns: {
          credit_notes: number;
          credit_tax_minor: number;
          gross_minor: number;
          label: Json;
          office: string;
          rate: number;
          receipts: number;
          tax_code: string;
          tax_minor: number;
          taxable_minor: number;
        }[];
      };
      report_tax_codes: {
        Args: { p_branch: string; p_from: string; p_to: string };
        Returns: {
          gst_rate: number;
          item_code: string;
          qty: number;
          tax_category: string;
          taxable_minor: number;
          taxes: Json;
        }[];
      };
      report_vat: {
        Args: { p_branch: string; p_month: string };
        Returns: {
          entries: number;
          kind: string;
          tax2_minor: number;
          taxable_minor: number;
          vat_minor: number;
        }[];
      };
      request_import: { Args: { p: Json }; Returns: string };
      request_leave: { Args: { p: Json }; Returns: string };
      request_plan: {
        Args: { p_business: string; p_months: number; p_note: string; p_plan?: string };
        Returns: undefined;
      };
      request_refund: { Args: { p: Json }; Returns: string };
      require_can: {
        Args: { p_branch: string; p_capability: string };
        Returns: {
          active: boolean;
          business_id: string;
          created_at: string;
          default_branch_id: string | null;
          display_name: string;
          id: string;
          phone: string | null;
          role: Database['public']['Enums']['member_role'];
          user_id: string;
          username: string | null;
        };
        SetofOptions: {
          from: '*';
          to: 'members';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      require_can_business: {
        Args: { p_business: string; p_capability: string };
        Returns: {
          active: boolean;
          business_id: string;
          created_at: string;
          default_branch_id: string | null;
          display_name: string;
          id: string;
          phone: string | null;
          role: Database['public']['Enums']['member_role'];
          user_id: string;
          username: string | null;
        };
        SetofOptions: {
          from: '*';
          to: 'members';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      require_member: {
        Args: { p_branch: string; p_roles: Database['public']['Enums']['member_role'][] };
        Returns: {
          active: boolean;
          business_id: string;
          created_at: string;
          default_branch_id: string | null;
          display_name: string;
          id: string;
          phone: string | null;
          role: Database['public']['Enums']['member_role'];
          user_id: string;
          username: string | null;
        };
        SetofOptions: {
          from: '*';
          to: 'members';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      require_plan: { Args: { p_business: string }; Returns: undefined };
      require_report: {
        Args: { p_branch: string };
        Returns: {
          active: boolean;
          business_id: string;
          created_at: string;
          default_branch_id: string | null;
          display_name: string;
          id: string;
          phone: string | null;
          role: Database['public']['Enums']['member_role'];
          user_id: string;
          username: string | null;
        };
        SetofOptions: {
          from: '*';
          to: 'members';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      restore_document_slot: { Args: { p_removal: string }; Returns: undefined };
      restore_staff: { Args: { p_actor: string; p_employee: string }; Returns: Json };
      return_cash_closing: { Args: { p_id: string; p_reason: string }; Returns: Json };
      return_session: { Args: { p: Json }; Returns: Json };
      reverse_adjustment: { Args: { p_id: string; p_reason: string }; Returns: undefined };
      reverse_expense: { Args: { p_id: string; p_reason: string }; Returns: undefined };
      reverse_purchase_bill: { Args: { p_id: string; p_reason: string }; Returns: undefined };
      role_alerts: { Args: Record<PropertyKey, never>; Returns: number };
      role_level: {
        Args: { p_capability: string; p_role: Database['public']['Enums']['member_role'] };
        Returns: string;
      };
      rostered: {
        Args: { p_date: string; p_employee: string; p_from: number; p_to: number };
        Returns: boolean;
      };
      rows_used: {
        Args: { p_ids: string[]; p_skip?: string[]; p_table: unknown };
        Returns: string[];
      };
      sale_is_visit: { Args: { p_sale: string }; Returns: boolean };
      sale_only_used: { Args: { p_sale: string }; Returns: boolean };
      salon_changed_hours: {
        Args: { a: Database['public']['Tables']['appointments']['Row'] };
        Returns: boolean;
      };
      salon_last_active: { Args: { p_business: string }; Returns: string };
      salon_month: { Args: { p_at?: string; p_business: string }; Returns: string };
      salon_plan: { Args: { p_business: string }; Returns: string };
      salon_status: {
        Args: {
          p_access: string;
          p_closed: string;
          p_free: string;
          p_paid: string;
          p_today: string;
        };
        Returns: string;
      };
      salons_monthly: {
        Args: { p_at: string };
        Returns: {
          business_id: string;
          currency: string;
          monthly_minor: number;
        }[];
      };
      save_address: { Args: { p: Json }; Returns: string };
      save_area: { Args: { p: Json }; Returns: string };
      set_customer_flag: { Args: { p_branch: string; p_customer: string; p_kind: string; p_reason: string }; Returns: undefined };
      save_booking_rules: { Args: { p: Json; p_branch: string }; Returns: undefined };
      save_branch_logo: {
        Args: { p_branch: string; p_logo?: string; p_source?: string; p_square: string };
        Returns: undefined;
      };
      save_break: { Args: { p: Json }; Returns: undefined };
      save_controls: { Args: { p: Json; p_branch: string }; Returns: Json };
      save_document: { Args: { p: Json }; Returns: string };
      save_employee: { Args: { p: Json }; Returns: string };
      save_expense_category: { Args: { p: Json }; Returns: string };
      save_free_time: {
        Args: { p_after: number | null; p_free: number | null; p_online?: boolean; p_service: string };
        Returns: undefined;
      };
      save_fx_rates: { Args: { p_day: string; p_rates: Json }; Returns: number };
      save_group_booking: { Args: { p: Json }; Returns: Json };
      save_guest_group: { Args: { p: Json }; Returns: Json };
      save_home_service: { Args: { p: Json; p_branch: string }; Returns: undefined };
      save_item: { Args: { p: Json }; Returns: string };
      save_leave_type: { Args: { p: Json }; Returns: string };
      save_loyalty: { Args: { p: Json }; Returns: undefined };
      save_membership: { Args: { p: Json }; Returns: string };
      save_owner_contact: { Args: { p_phone: string; p_whatsapp_ok: boolean }; Returns: undefined };
      save_package: { Args: { p: Json }; Returns: string };
      save_pet: { Args: { p: Json }; Returns: string };
      save_pet_settings: { Args: { p: Json }; Returns: undefined };
      save_repeat: { Args: { p: Json }; Returns: Json };
      save_report_card: { Args: { p: Json }; Returns: Json };
      save_room: {
        Args: { p_active?: boolean; p_branch: string; p_name: string; p_room: string };
        Returns: string;
      };
      save_service: { Args: { p: Json }; Returns: string };
      save_service_options: { Args: { p_groups: Json; p_service: string }; Returns: undefined };
      save_size_prices: { Args: { p: Json }; Returns: undefined };
      save_special_hours: { Args: { p: Json }; Returns: Json };
      save_staff_prices: { Args: { p_rows: Json; p_service: string }; Returns: undefined };
      save_supplier: { Args: { p: Json }; Returns: string };
      save_vaccination: { Args: { p: Json }; Returns: string };
      schedule_retention_deletions: { Args: Record<PropertyKey, never>; Returns: number };
      scrub_history: {
        Args: { p_business: string; p_new: string; p_old: string };
        Returns: undefined;
      };
      seed_expense_categories: { Args: { p_business: string }; Returns: undefined };
      seed_leave_types: { Args: { p_business: string }; Returns: undefined };
      seed_mode_catalogue: {
        Args: {
          p_branch: string;
          p_business: string;
          p_mode: Database['public']['Enums']['salon_mode'];
          p_names?: Json;
        };
        Returns: undefined;
      };
      seed_system_accounts: { Args: { p_business: string }; Returns: undefined };
      sees_phones: {
        Args: { m: Database['public']['Tables']['members']['Row']; p_branch: string };
        Returns: boolean;
      };
      sell_again_membership: { Args: { p_id: string }; Returns: undefined };
      sell_again_package: { Args: { p_id: string }; Returns: undefined };
      send_daily_digests: { Args: { p_now?: string }; Returns: number };
      send_test_push: { Args: { p_endpoint: string }; Returns: undefined };
      session_value: {
        Args: { p_n: number; p_sessions: number; p_value: number };
        Returns: number;
      };
      sessions_value: {
        Args: { p_done: number; p_n: number; p_sessions: number; p_value: number };
        Returns: number;
      };
      set_booking_people: { Args: { p: Json }; Returns: undefined };
      set_branch_cover: { Args: { p_branch: string; p_path: string }; Returns: undefined };
      set_branch_day: {
        Args: { p_branch: string; p_day_end_min: number; p_timezone: string };
        Returns: Json;
      };
      set_branch_google_review: {
        Args: { p_branch: string; p_on: boolean; p_url: string };
        Returns: Json;
      };
      set_branch_instagram: { Args: { p_branch: string; p_instagram: string }; Returns: string };
      set_branch_logo: { Args: { p_branch: string; p_path: string }; Returns: undefined };
      set_branch_mode: {
        Args: { p_branch: string; p_mode: Database['public']['Enums']['salon_mode'] };
        Returns: undefined;
      };
      set_gift_card_months: {
        Args: { p_business: string; p_months: number | null };
        Returns: undefined;
      };
      set_group_home: {
        Args: {
          p_group: string;
          p_home: Json;
          p_member: string;
          p_role: Database['public']['Enums']['member_role'];
        };
        Returns: undefined;
      };
      set_home_visit: {
        Args: {
          p_appointment: string;
          p_home: Json;
          p_member: string;
          p_role: Database['public']['Enums']['member_role'];
        };
        Returns: undefined;
      };
      set_item_tax: { Args: { p: Json; p_business: string }; Returns: number };
      set_leave_allowance: {
        Args: { p_adjust?: number; p_days: number; p_employee: string; p_type: string };
        Returns: undefined;
      };
      set_leave_year: { Args: { p_business: string; p_from: string }; Returns: undefined };
      set_login_type: {
        Args: { p_member: string; p_role: Database['public']['Enums']['member_role'] };
        Returns: Json;
      };
      set_membership_notes: {
        Args: { p_branch: string; p_id: string; p_notes: string };
        Returns: undefined;
      };
      set_my_branch: { Args: { p_branch: string }; Returns: undefined };
      set_my_consent: {
        Args: { p_granted: boolean; p_kind: string; p_source?: string };
        Returns: Json;
      };
      set_my_pin: { Args: { p_business: string; p_pin: string }; Returns: undefined };
      set_no_reminders: { Args: { p_customer: string; p_on: boolean }; Returns: undefined };
      set_online_booking: {
        Args: { p_branch: string; p_on: boolean; p_slug?: string };
        Returns: string;
      };
      set_opening_cash: { Args: { p_amount: number; p_branch: string }; Returns: undefined };
      set_opening_stock: { Args: { p_branch: string; p_items: Json }; Returns: undefined };
      set_package_users: { Args: { p: Json }; Returns: undefined };
      set_pet_people: { Args: { p_fit: Json; p_id: string }; Returns: undefined };
      set_reminder_note: { Args: { p_branch: string; p_note: string }; Returns: undefined };
      set_roster: { Args: { p_days: Json; p_employee: string }; Returns: undefined };
      set_sale_tip: { Args: { p: Json }; Returns: undefined };
      set_visit_address: { Args: { p_home: Json; p_id: string }; Returns: undefined };
      set_visit_person: { Args: { p_employee: string; p_id: string }; Returns: undefined };
      set_week_hours: { Args: { p_branch: string; p_days: Json }; Returns: undefined };
      settle_deposit: {
        Args: {
          a: Database['public']['Tables']['appointments']['Row'];
          p_actor: string;
          p_outcome: string;
        };
        Returns: undefined;
      };
      settle_group_home: {
        Args: { p_by_hand?: boolean; p_fee?: number; p_group: string };
        Returns: undefined;
      };
      shares_visit: {
        Args: { a: Database['public']['Tables']['appointments']['Row'] };
        Returns: boolean;
      };
      shift_at: { Args: { p_employee: string; p_local: string }; Returns: Record<string, unknown> };
      shift_group: { Args: { p_at: string; p_group: string }; Returns: string };
      shift_minutes: { Args: { p_end: string; p_start: string }; Returns: Record<string, unknown> };
      shift_on: { Args: { p_date: string; p_employee: string }; Returns: Record<string, unknown> };
      sign_hygiene_log: { Args: { p: Json }; Returns: string };
      site_company: { Args: Record<PropertyKey, never>; Returns: Json };
      site_contact: { Args: Record<PropertyKey, never>; Returns: Json };
      special_hours_of: {
        Args: { p_date: string; s: Database['public']['Tables']['special_hours']['Row'] };
        Returns: unknown;
      };
      special_on: {
        Args: { p_branch: string; p_date: string };
        Returns: {
          branch_id: string;
          business_id: string;
          created_at: string;
          created_by: string | null;
          day_end_min: number;
          estimated: boolean;
          friday_hours: Json | null;
          from_date: string;
          group_id: string;
          holiday: string | null;
          hours: Json | null;
          id: string;
          kind: string;
          name: string | null;
          names: Json | null;
          removed_at: string | null;
          repeat_until: string | null;
          repeats: boolean;
          to_date: string;
          updated_at: string;
        };
        SetofOptions: {
          from: '*';
          to: 'special_hours';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      special_span: {
        Args: { p_date: string; s: Database['public']['Tables']['special_hours']['Row'] };
        Returns: Record<string, unknown>;
      };
      split_last: { Args: { p_total: number; p_weights: number[] }; Returns: number[] };
      staff_directory: {
        Args: { p_business: string };
        Returns: {
          active: boolean;
          base_salary_minor: number;
          branch_id: string;
          colour: string;
          commission_bps: number;
          employee_code: string;
          employee_id: string;
          full_name: string;
          left_on: string;
          member_id: string;
          phone: string;
          role_title: string;
          roster: Json;
          started_on: string;
          username: string;
          wps_required: boolean;
        }[];
      };
      staff_has_records: { Args: { p_employee: string }; Returns: boolean };
      start_free_period: { Args: { p_business: string; p_owner: string }; Returns: undefined };
      start_pet_bath: { Args: { p: Json }; Returns: Json };
      start_pet_groom: { Args: { p: Json }; Returns: Json };
      start_pet_services: { Args: { p_branch: string; p_names?: Json }; Returns: boolean };
      start_pet_visit: { Args: { p: Json }; Returns: undefined };
      start_service: { Args: { p_id: string }; Returns: undefined };
      starter_name: {
        Args: { p_english: string; p_kind: string; p_max: number; p_names: Json };
        Returns: string;
      };
      starter_price: { Args: { p_aed_fils: number; p_currency: string }; Returns: number };
      stock_books_check: { Args: { p_business: string }; Returns: Json };
      stock_in: {
        Args: { p_branch: string; p_cost: number; p_item: string; p_qty: number };
        Returns: number;
      };
      stock_state: {
        Args: {
          p_active: boolean;
          p_kind: Database['public']['Enums']['item_kind'];
          p_qty: number;
          p_reorder: number;
        };
        Returns: string;
      };
      stylist_home_visit: { Args: { p_appointment: string }; Returns: boolean };
      submit_cash_count: { Args: { p: Json }; Returns: Json };
      supplier_balances: {
        Args: { p_business: string };
        Returns: {
          balance_minor: number;
          name: string;
          open_bills: number;
          overdue_minor: number;
          phone: string;
          supplier_id: string;
          terms_days: number;
        }[];
      };
      support_add: {
        Args: { p_author: string; p_body: string; p_channel?: string; p_thread: string };
        Returns: undefined;
      };
      support_ai_call: {
        Args: {
          p_completion: number;
          p_error: string;
          p_model: string;
          p_ms: number;
          p_prompt: number;
          p_provider: string;
          p_purpose: string;
          p_status: number;
          p_thread: string;
          p_total: number;
        };
        Returns: undefined;
      };
      support_assistant_reply: {
        Args: {
          p_article?: string;
          p_body: string;
          p_handover: boolean;
          p_layer?: string;
          p_thread: string;
        };
        Returns: boolean;
      };
      support_context: { Args: { p: Json }; Returns: Json };
      support_guest_send: { Args: { p: Json }; Returns: undefined };
      support_guest_thread: { Args: { p_token: string }; Returns: Json };
      support_help_turn: {
        Args: { t: Database['public']['Tables']['support_threads']['Row'] };
        Returns: boolean;
      };
      support_is_test: { Args: { p_business: string; p_test: boolean }; Returns: boolean };
      support_last_rating: { Args: { p_thread: string }; Returns: string };
      support_mine: { Args: Record<PropertyKey, never>; Returns: Json };
      support_rate: { Args: { p_rating: string; p_thread: string }; Returns: undefined };
      support_rating_since_solved: { Args: { p_thread: string }; Returns: string };
      support_send: { Args: { p: Json }; Returns: string };
      support_thread_json: { Args: { p_thread: string }; Returns: Json };
      support_tick: { Args: Record<PropertyKey, never>; Returns: undefined };
      support_token_hash: { Args: { p_token: string }; Returns: string };
      support_unread: { Args: Record<PropertyKey, never>; Returns: number };
      support_whatsapp_of: { Args: { p_thread: string }; Returns: string };
      support_who: { Args: { p_thread: string }; Returns: string };
      tags_ok: { Args: { p: string[] }; Returns: boolean };
      take_alerts: {
        Args: { p_limit?: number };
        Returns: {
          body: string;
          currency: string;
          data: Json;
          entity_id: string;
          entity_type: string;
          id: string;
          language: string;
          member_id: string;
          timezone: string;
          title: string;
          tokens: string[];
          type: string;
          web: Json;
        }[];
      };
      take_back_import: { Args: { p_request: string }; Returns: undefined };
      takes_clients: { Args: { p_role_title: string }; Returns: boolean };
      takes_home_payment: { Args: { p_appointment: string; p_member: string }; Returns: boolean };
      tax_calc: {
        Args: {
          p_country: string;
          p_date: string;
          p_inclusive: boolean;
          p_legacy: Json;
          p_lines: Json;
          p_region: string;
          p_registered: boolean;
          p_sale_discount?: number;
          p_tip?: number;
          p_us_rate: number;
          p_us_services: boolean;
        };
        Returns: Json;
      };
      tax_compute: {
        Args: {
          p_branch: string;
          p_date: string;
          p_lines: Json;
          p_sale_discount?: number;
          p_tip?: number;
        };
        Returns: Json;
      };
      tax_mode: { Args: { p_level: string; p_registered: boolean }; Returns: string };
      tax_on: { Args: { p_base: number; p_inclusive: boolean; p_rate: number }; Returns: number };
      tax_settings: { Args: Record<PropertyKey, never>; Returns: Json };
      tax_snapshot_of: {
        Args: { p_branch: string; p_date: string; p_receipt_no: string; p_result: Json };
        Returns: Json;
      };
      terms_settings: { Args: Record<PropertyKey, never>; Returns: Json };
      terms_version: { Args: Record<PropertyKey, never>; Returns: string };
      tips_account: { Args: { p_business: string; p_from: string; p_to: string }; Returns: Json };
      tips_owed: {
        Args: { p_branch: string };
        Returns: {
          employee_id: string;
          full_name: string;
          owed_minor: number;
        }[];
      };
      tomorrow_bookings: {
        Args: { p_branch: string };
        Returns: {
          customer_name: string;
          has_phone: boolean;
          id: string;
          scheduled_at: string;
          sent_at: string;
          sent_by: string;
          services: string;
          staff_name: string;
        }[];
      };
      touch_seen: { Args: { p_business: string; p_language?: string }; Returns: undefined };
      travel_after: { Args: { p_appointment: string }; Returns: number };
      travel_before: { Args: { p_appointment: string }; Returns: number };
      travel_fee_for: {
        Args: { p_distance: number; p_fee: number; p_kind: string };
        Returns: number;
      };
      travel_fits: {
        Args: {
          p_after: number;
          p_at: string;
          p_before: number;
          p_branch: string;
          p_employee: string;
          p_minutes: number;
        };
        Returns: boolean;
      };
      unclaim_licence_reminder: { Args: Record<PropertyKey, never>; Returns: undefined };
      unclaim_owner_email: { Args: { p_email: string }; Returns: undefined };
      unclaim_plan_alert: { Args: { p_event: string }; Returns: undefined };
      unclaim_support_alert: { Args: { p_thread: string }; Returns: undefined };
      unclaim_support_assistant: { Args: { p_thread: string }; Returns: undefined };
      undo_balances: {
        Args: { i: Database['public']['Tables']['imports']['Row']; p_member: string };
        Returns: Json;
      };
      undo_commission_paid: { Args: { p_id: string; p_reason: string }; Returns: undefined };
      put_back_visit: { Args: { p_id: string }; Returns: undefined };
      undo_no_show: { Args: { p_id: string; p_reason?: string }; Returns: undefined };
      unique_booking_slug: { Args: { p_name: string }; Returns: string };
      unique_business_code: { Args: { p_name: string }; Returns: string };
      unnamed_tips: {
        Args: { p_branch: string };
        Returns: {
          business_date: string;
          left_minor: number;
          number: number;
          receipt_no: string;
          sale_id: string;
          suggested_id: string;
        }[];
      };
      unregister_push_token: { Args: { p_token: string }; Returns: undefined };
      unregister_web_push: { Args: { p_endpoint: string }; Returns: undefined };
      update_branch: { Args: { p: Json; p_branch: string }; Returns: undefined };
      update_branch_tax: { Args: { p: Json; p_branch: string }; Returns: Json };
      update_document: { Args: { p: Json }; Returns: undefined };
      update_my_profile: { Args: { p: Json }; Returns: undefined };
      use_approval: {
        Args: {
          p_action: string;
          p_amount: number;
          p_approval: string;
          p_branch: string;
          p_limit: number;
          p_member: string;
          p_ref_id: string;
          p_ref_type: string;
        };
        Returns: {
          action: string;
          amount: number | null;
          approved_by: string | null;
          approved_name: string;
          branch_id: string;
          business_id: string;
          created_at: string;
          details: NonNullable<Json>;
          expires_at: string | null;
          id: string;
          limit_amount: number | null;
          method: string;
          reason: string | null;
          ref_id: string | null;
          ref_type: string | null;
          requested_by: string | null;
          requested_name: string;
          used_at: string | null;
        };
        SetofOptions: {
          from: '*';
          to: 'approvals';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      vaccinations_due: { Args: { p_branch: string; p_month?: string }; Returns: Json };
      vaccinations_ending: {
        Args: { p_business: string; p_from: string; p_to: string };
        Returns: {
          expires_on: string;
          id: string;
          name: string;
          pet_id: string;
          reminded_at: string;
        }[];
      };
      valid_hours: { Args: { p: Json }; Returns: boolean };
      valid_names: { Args: { p: Json }; Returns: boolean };
      visit_step: { Args: { p_id: string; p_step: string }; Returns: Json };
      visits_clash: {
        Args: {
          p_after: number;
          p_after2: number;
          p_at: string;
          p_at2: string;
          p_before: number;
          p_before2: number;
          p_min: number;
          p_min2: number;
        };
        Returns: boolean;
      };
      waiting_request: {
        Args: { p_business: string };
        Returns: {
          first_at: string;
          months: number;
          times: number;
        }[];
      };
      waitlist_add: { Args: { p: Json }; Returns: string };
      waitlist_free: {
        Args: { p_id: string };
        Returns: {
          slot: string;
          starts_at: string;
        }[];
      };
      waitlist_offer: { Args: { p_at: string; p_id: string }; Returns: undefined };
      waitlist_open: { Args: { p_branch: string }; Returns: Json };
      waitlist_remove: { Args: { p_id: string }; Returns: undefined };
      warn_salon_deletion: {
        Args: {
          p_business: string;
          p_delete_on: string;
          p_dispatch?: boolean;
          p_kind: string;
          p_months?: number;
        };
        Returns: number;
      };
      web_push_endpoint_ok: { Args: { p_endpoint: string }; Returns: boolean };
      week_hours_end: { Args: { p_branch: string }; Returns: number };
      with_tax: {
        Args: { p_amount: number; p_branch: string; p_category: string };
        Returns: number;
      };
      works_on: { Args: { p_date: string; p_employee: string }; Returns: unknown };
      wps_status: { Args: { p_business: string }; Returns: Json };
      write_audit: {
        Args: {
          p_action: string;
          p_actor: string;
          p_after?: Json;
          p_before?: Json;
          p_branch: string;
          p_business: string;
          p_entity_id: string;
          p_entity_type: string;
          p_summary: string;
        };
        Returns: undefined;
      };
    };
    Enums: {
      account_type: 'asset' | 'liability' | 'equity' | 'income' | 'expense';
      appointment_source: 'walk_in' | 'phone' | 'staff' | 'app';
      appointment_status:
        'booked' | 'waiting' | 'in_progress' | 'completed' | 'cancelled' | 'no_show';
      deposit_status: 'none' | 'held' | 'applied' | 'forfeited' | 'refunded';
      item_kind: 'consumable' | 'retail' | 'tool';
      member_role: 'owner' | 'manager' | 'cashier' | 'staff' | 'accountant';
      payment_method: 'cash' | 'card' | 'wallet' | 'bank';
      sale_line_kind:
        | 'service'
        | 'retail'
        | 'custom'
        | 'gift_card'
        | 'package'
        | 'membership'
        | 'package_use'
        | 'membership_use'
        | 'joining_fee'
        | 'travel_fee';
      sale_status: 'completed' | 'partially_refunded' | 'refunded';
      salon_mode: 'gents' | 'ladies' | 'unisex' | 'wellness' | 'pets';
      stock_reason:
        | 'purchase'
        | 'service_use'
        | 'retail_sale'
        | 'adjustment'
        | 'count'
        | 'reversal'
        | 'opening';
      vat_mode: 'off' | 'on';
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
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {
      account_type: ['asset', 'liability', 'equity', 'income', 'expense'],
      appointment_source: ['walk_in', 'phone', 'staff', 'app'],
      appointment_status: ['booked', 'waiting', 'in_progress', 'completed', 'cancelled', 'no_show'],
      deposit_status: ['none', 'held', 'applied', 'forfeited', 'refunded'],
      item_kind: ['consumable', 'retail', 'tool'],
      member_role: ['owner', 'manager', 'cashier', 'staff', 'accountant'],
      payment_method: ['cash', 'card', 'wallet', 'bank'],
      sale_line_kind: [
        'service',
        'retail',
        'custom',
        'gift_card',
        'package',
        'membership',
        'package_use',
        'membership_use',
        'joining_fee',
        'travel_fee',
      ],
      sale_status: ['completed', 'partially_refunded', 'refunded'],
      salon_mode: ['gents', 'ladies', 'unisex', 'wellness', 'pets'],
      stock_reason: [
        'purchase',
        'service_use',
        'retail_sale',
        'adjustment',
        'count',
        'reversal',
        'opening',
      ],
      vat_mode: ['off', 'on'],
    },
  },
} as const;
