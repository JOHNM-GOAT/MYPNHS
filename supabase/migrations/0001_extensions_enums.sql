create extension if not exists pgcrypto;

create type public.app_role          as enum ('school_head','registrar','program_head','teacher','learner','guardian');
create type public.slot_kind         as enum ('class','break','lunch','special_program','lac');
create type public.room_type         as enum ('classroom','science_lab','ict_lab','speech_lab','gym','other');
create type public.schedule_status   as enum ('draft','submitted','returned','published','superseded','discarded');
create type public.run_status        as enum ('queued','running','succeeded','infeasible','timeout','failed','invalid_input');
create type public.session_status    as enum ('scheduled','open','closed','not_held','cancelled');
create type public.attendance_status as enum ('present','late','absent','excused','cut_class','early_dismissal');
create type public.entry_method      as enum ('qr','manual','system');
create type public.notif_event       as enum ('absent','late','cut_class','early_dismissal','weekly_conversion');
create type public.notif_status      as enum ('queued','sending','submitted','pending','sent','failed','refunded','skipped');
create type public.unavail_reason    as enum ('jhs_class','aral','auxiliary','other');

create schema if not exists private;   -- RLS helper functions; NOT exposed through the API
