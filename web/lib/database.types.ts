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
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      attendance_conversions: {
        Row: {
          created_at: string
          id: string
          learner_id: string
          revoked_at: string | null
          seq: number
          source_record_ids: string[]
          status: string
          week_start: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          learner_id: string
          revoked_at?: string | null
          seq: number
          source_record_ids: string[]
          status?: string
          week_start: string
        }
        Update: {
          created_at?: string
          id?: string
          learner_id?: string
          revoked_at?: string | null
          seq?: number
          source_record_ids?: string[]
          status?: string
          week_start?: string
        }
        Relationships: [
          {
            foreignKeyName: "attendance_conversions_learner_id_fkey"
            columns: ["learner_id"]
            isOneToOne: false
            referencedRelation: "learners"
            referencedColumns: ["user_id"]
          },
        ]
      }
      attendance_records: {
        Row: {
          created_at: string
          device_hash: string | null
          engagement: number | null
          entry_method: Database["public"]["Enums"]["entry_method"]
          id: string
          is_excused: boolean
          learner_id: string
          reason: string | null
          recorded_by: string | null
          scan_accuracy_m: number | null
          scan_distance_m: number | null
          scan_lat: number | null
          scan_lng: number | null
          session_id: string
          status: Database["public"]["Enums"]["attendance_status"]
          time_in: string | null
          time_out: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          device_hash?: string | null
          engagement?: number | null
          entry_method: Database["public"]["Enums"]["entry_method"]
          id?: string
          is_excused?: boolean
          learner_id: string
          reason?: string | null
          recorded_by?: string | null
          scan_accuracy_m?: number | null
          scan_distance_m?: number | null
          scan_lat?: number | null
          scan_lng?: number | null
          session_id: string
          status: Database["public"]["Enums"]["attendance_status"]
          time_in?: string | null
          time_out?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          device_hash?: string | null
          engagement?: number | null
          entry_method?: Database["public"]["Enums"]["entry_method"]
          id?: string
          is_excused?: boolean
          learner_id?: string
          reason?: string | null
          recorded_by?: string | null
          scan_accuracy_m?: number | null
          scan_distance_m?: number | null
          scan_lat?: number | null
          scan_lng?: number | null
          session_id?: string
          status?: Database["public"]["Enums"]["attendance_status"]
          time_in?: string | null
          time_out?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "attendance_records_learner_id_fkey"
            columns: ["learner_id"]
            isOneToOne: false
            referencedRelation: "learners"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "attendance_records_recorded_by_fkey"
            columns: ["recorded_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "attendance_records_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "class_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      audit_log: {
        Row: {
          action: string
          actor_id: string | null
          created_at: string
          id: number
          new_data: Json | null
          old_data: Json | null
          reason: string | null
          record_id: string | null
          table_name: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id?: string | null
          created_at?: string
          id?: never
          new_data?: Json | null
          old_data?: Json | null
          reason?: string | null
          record_id?: string | null
          table_name: string
        }
        Update: {
          action?: string
          actor_id?: string | null
          created_at?: string
          id?: never
          new_data?: Json | null
          old_data?: Json | null
          reason?: string | null
          record_id?: string | null
          table_name?: string
        }
        Relationships: []
      }
      calendar_exceptions: {
        Row: {
          day: string
          reason: string
          term_id: string
        }
        ComputedFields: never
        Insert: {
          day: string
          reason: string
          term_id: string
        }
        Update: {
          day?: string
          reason?: string
          term_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "calendar_exceptions_term_id_fkey"
            columns: ["term_id"]
            isOneToOne: false
            referencedRelation: "terms"
            referencedColumns: ["id"]
          },
        ]
      }
      class_sessions: {
        Row: {
          auto_closed: boolean
          closed_at: string | null
          closed_by: string | null
          ends_at: string
          id: string
          notices_confirmed: boolean
          opened_at: string | null
          opened_by: string | null
          room_id: string
          schedule_entry_id: string
          section_id: string
          session_date: string
          starts_at: string
          status: Database["public"]["Enums"]["session_status"]
          subject_id: string
          teacher_id: string
          term_id: string
        }
        ComputedFields: never
        Insert: {
          auto_closed?: boolean
          closed_at?: string | null
          closed_by?: string | null
          ends_at: string
          id?: string
          notices_confirmed?: boolean
          opened_at?: string | null
          opened_by?: string | null
          room_id: string
          schedule_entry_id: string
          section_id: string
          session_date: string
          starts_at: string
          status?: Database["public"]["Enums"]["session_status"]
          subject_id: string
          teacher_id: string
          term_id: string
        }
        Update: {
          auto_closed?: boolean
          closed_at?: string | null
          closed_by?: string | null
          ends_at?: string
          id?: string
          notices_confirmed?: boolean
          opened_at?: string | null
          opened_by?: string | null
          room_id?: string
          schedule_entry_id?: string
          section_id?: string
          session_date?: string
          starts_at?: string
          status?: Database["public"]["Enums"]["session_status"]
          subject_id?: string
          teacher_id?: string
          term_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "class_sessions_closed_by_fkey"
            columns: ["closed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "class_sessions_opened_by_fkey"
            columns: ["opened_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "class_sessions_room_id_fkey"
            columns: ["room_id"]
            isOneToOne: false
            referencedRelation: "rooms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "class_sessions_schedule_entry_id_fkey"
            columns: ["schedule_entry_id"]
            isOneToOne: false
            referencedRelation: "schedule_entries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "class_sessions_section_id_fkey"
            columns: ["section_id"]
            isOneToOne: false
            referencedRelation: "sections"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "class_sessions_subject_id_fkey"
            columns: ["subject_id"]
            isOneToOne: false
            referencedRelation: "subjects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "class_sessions_teacher_id_fkey"
            columns: ["teacher_id"]
            isOneToOne: false
            referencedRelation: "teachers"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "class_sessions_term_id_fkey"
            columns: ["term_id"]
            isOneToOne: false
            referencedRelation: "terms"
            referencedColumns: ["id"]
          },
        ]
      }
      enrollments: {
        Row: {
          learner_id: string
          section_id: string
          term_id: string
        }
        ComputedFields: never
        Insert: {
          learner_id: string
          section_id: string
          term_id: string
        }
        Update: {
          learner_id?: string
          section_id?: string
          term_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "enrollments_learner_id_fkey"
            columns: ["learner_id"]
            isOneToOne: false
            referencedRelation: "learners"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "enrollments_section_id_fkey"
            columns: ["section_id"]
            isOneToOne: false
            referencedRelation: "sections"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "enrollments_term_id_fkey"
            columns: ["term_id"]
            isOneToOne: false
            referencedRelation: "terms"
            referencedColumns: ["id"]
          },
        ]
      }
      guardians: {
        Row: {
          consent_recorded_at: string | null
          full_name: string
          id: string
          is_verified: boolean
          last_sms_failed_at: string | null
          mobile_e164: string | null
          sms_consent: boolean
          user_id: string | null
          verified_at: string | null
          verified_by: string | null
        }
        ComputedFields: never
        Insert: {
          consent_recorded_at?: string | null
          full_name: string
          id?: string
          is_verified?: boolean
          last_sms_failed_at?: string | null
          mobile_e164?: string | null
          sms_consent?: boolean
          user_id?: string | null
          verified_at?: string | null
          verified_by?: string | null
        }
        Update: {
          consent_recorded_at?: string | null
          full_name?: string
          id?: string
          is_verified?: boolean
          last_sms_failed_at?: string | null
          mobile_e164?: string | null
          sms_consent?: boolean
          user_id?: string | null
          verified_at?: string | null
          verified_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "guardians_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "guardians_verified_by_fkey"
            columns: ["verified_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      learner_guardians: {
        Row: {
          guardian_id: string
          learner_id: string
          receives_sms: boolean
          relationship: string
        }
        ComputedFields: never
        Insert: {
          guardian_id: string
          learner_id: string
          receives_sms?: boolean
          relationship: string
        }
        Update: {
          guardian_id?: string
          learner_id?: string
          receives_sms?: boolean
          relationship?: string
        }
        Relationships: [
          {
            foreignKeyName: "learner_guardians_guardian_id_fkey"
            columns: ["guardian_id"]
            isOneToOne: false
            referencedRelation: "guardians"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "learner_guardians_learner_id_fkey"
            columns: ["learner_id"]
            isOneToOne: false
            referencedRelation: "learners"
            referencedColumns: ["user_id"]
          },
        ]
      }
      learners: {
        Row: {
          first_name: string
          last_name: string
          lrn: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          first_name: string
          last_name: string
          lrn: string
          user_id: string
        }
        Update: {
          first_name?: string
          last_name?: string
          lrn?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "learners_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          attempts: number
          attendance_record_id: string | null
          claimed_at: string | null
          conversion_id: string | null
          created_at: string
          dedupe_key: string
          event_type: Database["public"]["Enums"]["notif_event"]
          final_status_at: string | null
          guardian_id: string | null
          id: string
          last_error: string | null
          learner_id: string
          message: string | null
          next_attempt_at: string
          provider_message_id: string | null
          skip_reason: string | null
          status: Database["public"]["Enums"]["notif_status"]
          status_checked_at: string | null
          submitted_at: string | null
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          attendance_record_id?: string | null
          claimed_at?: string | null
          conversion_id?: string | null
          created_at?: string
          dedupe_key: string
          event_type: Database["public"]["Enums"]["notif_event"]
          final_status_at?: string | null
          guardian_id?: string | null
          id?: string
          last_error?: string | null
          learner_id: string
          message?: string | null
          next_attempt_at?: string
          provider_message_id?: string | null
          skip_reason?: string | null
          status?: Database["public"]["Enums"]["notif_status"]
          status_checked_at?: string | null
          submitted_at?: string | null
        }
        Update: {
          attempts?: number
          attendance_record_id?: string | null
          claimed_at?: string | null
          conversion_id?: string | null
          created_at?: string
          dedupe_key?: string
          event_type?: Database["public"]["Enums"]["notif_event"]
          final_status_at?: string | null
          guardian_id?: string | null
          id?: string
          last_error?: string | null
          learner_id?: string
          message?: string | null
          next_attempt_at?: string
          provider_message_id?: string | null
          skip_reason?: string | null
          status?: Database["public"]["Enums"]["notif_status"]
          status_checked_at?: string | null
          submitted_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "notifications_attendance_record_id_fkey"
            columns: ["attendance_record_id"]
            isOneToOne: false
            referencedRelation: "attendance_records"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_conversion_id_fkey"
            columns: ["conversion_id"]
            isOneToOne: false
            referencedRelation: "attendance_conversions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_guardian_id_fkey"
            columns: ["guardian_id"]
            isOneToOne: false
            referencedRelation: "guardians"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_learner_id_fkey"
            columns: ["learner_id"]
            isOneToOne: false
            referencedRelation: "learners"
            referencedColumns: ["user_id"]
          },
        ]
      }
      profiles: {
        Row: {
          created_at: string
          full_name: string
          id: string
          is_active: boolean
          username: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          full_name: string
          id: string
          is_active?: boolean
          username: string
        }
        Update: {
          created_at?: string
          full_name?: string
          id?: string
          is_active?: boolean
          username?: string
        }
        Relationships: []
      }
      program_heads: {
        Row: {
          program_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          program_id: string
          user_id: string
        }
        Update: {
          program_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "program_heads_program_id_fkey"
            columns: ["program_id"]
            isOneToOne: false
            referencedRelation: "programs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "program_heads_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      programs: {
        Row: {
          code: string
          id: string
          name: string
        }
        ComputedFields: never
        Insert: {
          code: string
          id?: string
          name: string
        }
        Update: {
          code?: string
          id?: string
          name?: string
        }
        Relationships: []
      }
      rooms: {
        Row: {
          geofence_radius_m: number | null
          id: string
          latitude: number | null
          longitude: number | null
          name: string
          room_type: Database["public"]["Enums"]["room_type"]
        }
        ComputedFields: never
        Insert: {
          geofence_radius_m?: number | null
          id?: string
          latitude?: number | null
          longitude?: number | null
          name: string
          room_type?: Database["public"]["Enums"]["room_type"]
        }
        Update: {
          geofence_radius_m?: number | null
          id?: string
          latitude?: number | null
          longitude?: number | null
          name?: string
          room_type?: Database["public"]["Enums"]["room_type"]
        }
        Relationships: []
      }
      schedule_entries: {
        Row: {
          id: string
          is_manual_edit: boolean
          room_id: string
          schedule_id: string
          section_id: string
          teacher_id: string
          teaching_load_id: string
          time_slot_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          is_manual_edit?: boolean
          room_id: string
          schedule_id: string
          section_id: string
          teacher_id: string
          teaching_load_id: string
          time_slot_id: string
        }
        Update: {
          id?: string
          is_manual_edit?: boolean
          room_id?: string
          schedule_id?: string
          section_id?: string
          teacher_id?: string
          teaching_load_id?: string
          time_slot_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "schedule_entries_room_id_fkey"
            columns: ["room_id"]
            isOneToOne: false
            referencedRelation: "rooms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "schedule_entries_schedule_id_fkey"
            columns: ["schedule_id"]
            isOneToOne: false
            referencedRelation: "schedules"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "schedule_entries_teaching_load_id_fkey"
            columns: ["teaching_load_id"]
            isOneToOne: false
            referencedRelation: "teaching_loads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "schedule_entries_time_slot_id_fkey"
            columns: ["time_slot_id"]
            isOneToOne: false
            referencedRelation: "time_slots"
            referencedColumns: ["id"]
          },
        ]
      }
      schedule_runs: {
        Row: {
          created_at: string
          error: string | null
          finished_at: string | null
          id: string
          options: NonNullable<Json>
          report: Json | null
          requested_by: string
          schedule_id: string | null
          started_at: string | null
          status: Database["public"]["Enums"]["run_status"]
          term_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          error?: string | null
          finished_at?: string | null
          id?: string
          options?: NonNullable<Json>
          report?: Json | null
          requested_by: string
          schedule_id?: string | null
          started_at?: string | null
          status?: Database["public"]["Enums"]["run_status"]
          term_id: string
        }
        Update: {
          created_at?: string
          error?: string | null
          finished_at?: string | null
          id?: string
          options?: NonNullable<Json>
          report?: Json | null
          requested_by?: string
          schedule_id?: string | null
          started_at?: string | null
          status?: Database["public"]["Enums"]["run_status"]
          term_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "schedule_runs_requested_by_fkey"
            columns: ["requested_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "schedule_runs_schedule_fk"
            columns: ["schedule_id"]
            isOneToOne: false
            referencedRelation: "schedules"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "schedule_runs_term_id_fkey"
            columns: ["term_id"]
            isOneToOne: false
            referencedRelation: "terms"
            referencedColumns: ["id"]
          },
        ]
      }
      schedules: {
        Row: {
          approved_at: string | null
          approved_by: string | null
          created_at: string
          created_by: string
          id: string
          review_comment: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          run_id: string | null
          status: Database["public"]["Enums"]["schedule_status"]
          submitted_at: string | null
          submitted_by: string | null
          term_id: string
          version: number
        }
        ComputedFields: never
        Insert: {
          approved_at?: string | null
          approved_by?: string | null
          created_at?: string
          created_by: string
          id?: string
          review_comment?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          run_id?: string | null
          status?: Database["public"]["Enums"]["schedule_status"]
          submitted_at?: string | null
          submitted_by?: string | null
          term_id: string
          version: number
        }
        Update: {
          approved_at?: string | null
          approved_by?: string | null
          created_at?: string
          created_by?: string
          id?: string
          review_comment?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          run_id?: string | null
          status?: Database["public"]["Enums"]["schedule_status"]
          submitted_at?: string | null
          submitted_by?: string | null
          term_id?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "schedules_approved_by_fkey"
            columns: ["approved_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "schedules_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "schedules_reviewed_by_fkey"
            columns: ["reviewed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "schedules_run_id_fkey"
            columns: ["run_id"]
            isOneToOne: false
            referencedRelation: "schedule_runs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "schedules_submitted_by_fkey"
            columns: ["submitted_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "schedules_term_id_fkey"
            columns: ["term_id"]
            isOneToOne: false
            referencedRelation: "terms"
            referencedColumns: ["id"]
          },
        ]
      }
      school_settings: {
        Row: {
          auto_close_after_minutes: number
          conversion_threshold: number
          geofence_enabled: boolean
          geofence_max_accuracy_m: number
          geofence_radius_m: number
          id: number
          late_grace_minutes: number
          qr_window_seconds: number
          school_name: string
          session_open_early_minutes: number
          sms_enabled: boolean
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          auto_close_after_minutes?: number
          conversion_threshold?: number
          geofence_enabled?: boolean
          geofence_max_accuracy_m?: number
          geofence_radius_m?: number
          id?: number
          late_grace_minutes?: number
          qr_window_seconds?: number
          school_name?: string
          session_open_early_minutes?: number
          sms_enabled?: boolean
          updated_at?: string
        }
        Update: {
          auto_close_after_minutes?: number
          conversion_threshold?: number
          geofence_enabled?: boolean
          geofence_max_accuracy_m?: number
          geofence_radius_m?: number
          id?: number
          late_grace_minutes?: number
          qr_window_seconds?: number
          school_name?: string
          session_open_early_minutes?: number
          sms_enabled?: boolean
          updated_at?: string
        }
        Relationships: []
      }
      sections: {
        Row: {
          adviser_id: string | null
          grade_level: number
          home_room_id: string | null
          id: string
          name: string
          program_id: string
          school_year: string
        }
        ComputedFields: never
        Insert: {
          adviser_id?: string | null
          grade_level: number
          home_room_id?: string | null
          id?: string
          name: string
          program_id: string
          school_year: string
        }
        Update: {
          adviser_id?: string | null
          grade_level?: number
          home_room_id?: string | null
          id?: string
          name?: string
          program_id?: string
          school_year?: string
        }
        Relationships: [
          {
            foreignKeyName: "sections_adviser_id_fkey"
            columns: ["adviser_id"]
            isOneToOne: false
            referencedRelation: "teachers"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "sections_home_room_id_fkey"
            columns: ["home_room_id"]
            isOneToOne: false
            referencedRelation: "rooms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sections_program_id_fkey"
            columns: ["program_id"]
            isOneToOne: false
            referencedRelation: "programs"
            referencedColumns: ["id"]
          },
        ]
      }
      subjects: {
        Row: {
          code: string
          grade_level: number
          id: string
          name: string
          program_id: string | null
          required_room_type: Database["public"]["Enums"]["room_type"] | null
        }
        ComputedFields: never
        Insert: {
          code: string
          grade_level: number
          id?: string
          name: string
          program_id?: string | null
          required_room_type?: Database["public"]["Enums"]["room_type"] | null
        }
        Update: {
          code?: string
          grade_level?: number
          id?: string
          name?: string
          program_id?: string | null
          required_room_type?: Database["public"]["Enums"]["room_type"] | null
        }
        Relationships: [
          {
            foreignKeyName: "subjects_program_id_fkey"
            columns: ["program_id"]
            isOneToOne: false
            referencedRelation: "programs"
            referencedColumns: ["id"]
          },
        ]
      }
      teacher_qualifications: {
        Row: {
          subject_id: string
          teacher_id: string
        }
        ComputedFields: never
        Insert: {
          subject_id: string
          teacher_id: string
        }
        Update: {
          subject_id?: string
          teacher_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "teacher_qualifications_subject_id_fkey"
            columns: ["subject_id"]
            isOneToOne: false
            referencedRelation: "subjects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "teacher_qualifications_teacher_id_fkey"
            columns: ["teacher_id"]
            isOneToOne: false
            referencedRelation: "teachers"
            referencedColumns: ["user_id"]
          },
        ]
      }
      teacher_unavailability: {
        Row: {
          day_of_week: number
          end_time: string
          id: string
          note: string | null
          reason: Database["public"]["Enums"]["unavail_reason"]
          start_time: string
          teacher_id: string
          term_id: string
        }
        ComputedFields: never
        Insert: {
          day_of_week: number
          end_time: string
          id?: string
          note?: string | null
          reason: Database["public"]["Enums"]["unavail_reason"]
          start_time: string
          teacher_id: string
          term_id: string
        }
        Update: {
          day_of_week?: number
          end_time?: string
          id?: string
          note?: string | null
          reason?: Database["public"]["Enums"]["unavail_reason"]
          start_time?: string
          teacher_id?: string
          term_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "teacher_unavailability_teacher_id_fkey"
            columns: ["teacher_id"]
            isOneToOne: false
            referencedRelation: "teachers"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "teacher_unavailability_term_id_fkey"
            columns: ["term_id"]
            isOneToOne: false
            referencedRelation: "terms"
            referencedColumns: ["id"]
          },
        ]
      }
      teachers: {
        Row: {
          can_overload: boolean
          employee_id: string
          is_cross_level: boolean
          max_daily_teaching_minutes: number
          overload_daily_minutes: number
          position: string
          specialization: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          can_overload?: boolean
          employee_id: string
          is_cross_level?: boolean
          max_daily_teaching_minutes?: number
          overload_daily_minutes?: number
          position: string
          specialization?: string | null
          user_id: string
        }
        Update: {
          can_overload?: boolean
          employee_id?: string
          is_cross_level?: boolean
          max_daily_teaching_minutes?: number
          overload_daily_minutes?: number
          position?: string
          specialization?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "teachers_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      teaching_loads: {
        Row: {
          id: string
          meetings_per_week: number
          room_type_override: Database["public"]["Enums"]["room_type"] | null
          section_id: string
          subject_id: string
          teacher_id: string
          term_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          meetings_per_week: number
          room_type_override?: Database["public"]["Enums"]["room_type"] | null
          section_id: string
          subject_id: string
          teacher_id: string
          term_id: string
        }
        Update: {
          id?: string
          meetings_per_week?: number
          room_type_override?: Database["public"]["Enums"]["room_type"] | null
          section_id?: string
          subject_id?: string
          teacher_id?: string
          term_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "teaching_loads_section_id_fkey"
            columns: ["section_id"]
            isOneToOne: false
            referencedRelation: "sections"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "teaching_loads_subject_id_fkey"
            columns: ["subject_id"]
            isOneToOne: false
            referencedRelation: "subjects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "teaching_loads_teacher_id_fkey"
            columns: ["teacher_id"]
            isOneToOne: false
            referencedRelation: "teachers"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "teaching_loads_term_id_fkey"
            columns: ["term_id"]
            isOneToOne: false
            referencedRelation: "terms"
            referencedColumns: ["id"]
          },
        ]
      }
      terms: {
        Row: {
          end_date: string
          id: string
          is_current: boolean
          school_year: string
          semester: number
          start_date: string
        }
        ComputedFields: never
        Insert: {
          end_date: string
          id?: string
          is_current?: boolean
          school_year: string
          semester: number
          start_date: string
        }
        Update: {
          end_date?: string
          id?: string
          is_current?: boolean
          school_year?: string
          semester?: number
          start_date?: string
        }
        Relationships: []
      }
      time_slots: {
        Row: {
          day_of_week: number
          end_time: string
          id: string
          kind: Database["public"]["Enums"]["slot_kind"]
          period_no: number
          start_time: string
          term_id: string
        }
        ComputedFields: never
        Insert: {
          day_of_week: number
          end_time: string
          id?: string
          kind: Database["public"]["Enums"]["slot_kind"]
          period_no: number
          start_time: string
          term_id: string
        }
        Update: {
          day_of_week?: number
          end_time?: string
          id?: string
          kind?: Database["public"]["Enums"]["slot_kind"]
          period_no?: number
          start_time?: string
          term_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "time_slots_term_id_fkey"
            columns: ["term_id"]
            isOneToOne: false
            referencedRelation: "terms"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_roles_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      v_weekly_learner_summary: {
        Row: {
          absent: number | null
          avg_engagement: number | null
          cut: number | null
          early_dismissal: number | null
          excused: number | null
          late: number | null
          learner_id: string | null
          manual_entries: number | null
          present: number | null
          records: number | null
          strikes: number | null
          week_start: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "attendance_records_learner_id_fkey"
            columns: ["learner_id"]
            isOneToOne: false
            referencedRelation: "learners"
            referencedColumns: ["user_id"]
          },
        ]
      }
    }
    Functions: {
      auto_close_stale_sessions: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      bootstrap_school_head: {
        Args: { p_full_name: string; p_user_id: string; p_username: string }
        Returns: Json
      }
      close_session: {
        Args: {
          p_actor: string
          p_auto?: boolean
          p_cut_learners: string[]
          p_session: string
        }
        Returns: Json
      }
      confirm_auto_closed: {
        Args: { p_actor: string; p_session: string }
        Returns: Json
      }
      correct_attendance: {
        Args: {
          p_actor: string
          p_engagement: number
          p_is_excused: boolean
          p_reason: string
          p_record: string
          p_status: Database["public"]["Enums"]["attendance_status"]
          p_time_out: string
        }
        Returns: Json
      }
      enqueue_conversion_notifications: {
        Args: { p_conversion: string }
        Returns: undefined
      }
      enqueue_record_notifications: {
        Args: { p_record: string }
        Returns: undefined
      }
      open_session: {
        Args: { p_actor: string; p_session: string }
        Returns: Json
      }
      possible_cuts: {
        Args: { p_session: string }
        Returns: {
          earlier_subject: string
          earlier_time_in: string
          learner_id: string
        }[]
      }
      provision_profile: {
        Args: {
          p_actor: string
          p_employee_id?: string
          p_first_name?: string
          p_full_name: string
          p_guardian_id?: string
          p_is_cross_level?: boolean
          p_last_name?: string
          p_lrn?: string
          p_position?: string
          p_roles: Database["public"]["Enums"]["app_role"][]
          p_specialization?: string
          p_user_id: string
          p_username: string
        }
        Returns: Json
      }
      recompute_weekly_conversions: {
        Args: { p_learner: string; p_week_start: string }
        Returns: undefined
      }
      record_manual: {
        Args: {
          p_actor: string
          p_engagement: number
          p_is_excused: boolean
          p_learner: string
          p_reason: string
          p_session: string
          p_status: Database["public"]["Enums"]["attendance_status"]
          p_time_in: string
          p_time_out: string
        }
        Returns: Json
      }
      record_scan: {
        Args: {
          p_accuracy: number
          p_device_hash: string
          p_distance: number
          p_lat: number
          p_learner: string
          p_lng: number
          p_session: string
        }
        Returns: Json
      }
      set_engagement: {
        Args: { p_actor: string; p_record: string; p_value: number }
        Returns: Json
      }
      set_user_roles: {
        Args: {
          p_actor: string
          p_employee_id?: string
          p_roles: Database["public"]["Enums"]["app_role"][]
          p_user: string
        }
        Returns: Json
      }
    }
    Enums: {
      app_role:
        | "school_head"
        | "registrar"
        | "program_head"
        | "teacher"
        | "learner"
        | "guardian"
      attendance_status:
        | "present"
        | "late"
        | "absent"
        | "excused"
        | "cut_class"
        | "early_dismissal"
      entry_method: "qr" | "manual" | "system"
      notif_event:
        | "absent"
        | "late"
        | "cut_class"
        | "early_dismissal"
        | "weekly_conversion"
      notif_status:
        | "queued"
        | "sending"
        | "submitted"
        | "pending"
        | "sent"
        | "failed"
        | "refunded"
        | "skipped"
      room_type:
        | "classroom"
        | "science_lab"
        | "ict_lab"
        | "speech_lab"
        | "gym"
        | "other"
      run_status:
        | "queued"
        | "running"
        | "succeeded"
        | "infeasible"
        | "timeout"
        | "failed"
        | "invalid_input"
      schedule_status:
        | "draft"
        | "submitted"
        | "returned"
        | "published"
        | "superseded"
        | "discarded"
      session_status: "scheduled" | "open" | "closed" | "not_held" | "cancelled"
      slot_kind: "class" | "break" | "lunch" | "special_program" | "lac"
      unavail_reason: "jhs_class" | "aral" | "auxiliary" | "other"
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
        "school_head",
        "registrar",
        "program_head",
        "teacher",
        "learner",
        "guardian",
      ],
      attendance_status: [
        "present",
        "late",
        "absent",
        "excused",
        "cut_class",
        "early_dismissal",
      ],
      entry_method: ["qr", "manual", "system"],
      notif_event: [
        "absent",
        "late",
        "cut_class",
        "early_dismissal",
        "weekly_conversion",
      ],
      notif_status: [
        "queued",
        "sending",
        "submitted",
        "pending",
        "sent",
        "failed",
        "refunded",
        "skipped",
      ],
      room_type: [
        "classroom",
        "science_lab",
        "ict_lab",
        "speech_lab",
        "gym",
        "other",
      ],
      run_status: [
        "queued",
        "running",
        "succeeded",
        "infeasible",
        "timeout",
        "failed",
        "invalid_input",
      ],
      schedule_status: [
        "draft",
        "submitted",
        "returned",
        "published",
        "superseded",
        "discarded",
      ],
      session_status: ["scheduled", "open", "closed", "not_held", "cancelled"],
      slot_kind: ["class", "break", "lunch", "special_program", "lac"],
      unavail_reason: ["jhs_class", "aral", "auxiliary", "other"],
    },
  },
} as const
