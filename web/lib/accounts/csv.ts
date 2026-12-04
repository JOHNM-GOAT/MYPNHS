import Papa from 'papaparse';
import { isLrn, normalizePhMobile } from '@/lib/auth/username';

export type CsvError = { line: number; message: string };

export type LearnerRow = {
  line: number;
  lrn: string;
  lastName: string;
  firstName: string;
  sectionName: string;
  guardianFullName: string | null;
  guardianMobile9: string | null;
  guardianRelationship: string | null;
};

export type TeacherRow = {
  line: number;
  employeeId: string;
  fullName: string;
  position: string;
  specialization: string | null;
  isCrossLevel: boolean;
  email: string | null;
};

function parse(text: string, required: string[]) {
  const res = Papa.parse<Record<string, string>>(text.replace(/^﻿/, ''), {
    header: true,
    skipEmptyLines: 'greedy',
    transformHeader: (h) => h.trim().toLowerCase(),
  });
  const fields = res.meta.fields ?? [];
  const missing = required.filter((h) => !fields.includes(h));
  const parseErrors: CsvError[] = res.errors.map((e) => ({ line: (e.row ?? 0) + 2, message: e.message }));
  return { data: res.data, missing, parseErrors };
}

const cell = (raw: Record<string, string>, k: string) => (raw[k] ?? '').trim();

export function parseLearnerCsv(text: string): { rows: LearnerRow[]; errors: CsvError[] } {
  const { data, missing, parseErrors } = parse(text, ['lrn', 'last_name', 'first_name', 'section_name']);
  if (missing.length) return { rows: [], errors: [{ line: 1, message: `Missing column(s): ${missing.join(', ')}` }] };
  const rows: LearnerRow[] = [];
  const errors: CsvError[] = [...parseErrors];
  const seen = new Set<string>();
  data.forEach((raw, i) => {
    const line = i + 2;
    const lrn = cell(raw, 'lrn');
    const lastName = cell(raw, 'last_name');
    const firstName = cell(raw, 'first_name');
    const sectionName = cell(raw, 'section_name');
    const gName = cell(raw, 'guardian_full_name');
    const gMobile = cell(raw, 'guardian_mobile');
    const gRel = cell(raw, 'guardian_relationship');
    if (!isLrn(lrn)) { errors.push({ line, message: 'LRN must be exactly 12 digits' }); return; }
    if (seen.has(lrn)) { errors.push({ line, message: 'Duplicate LRN in file' }); return; }
    if (!lastName || !firstName) { errors.push({ line, message: 'First and last name are required' }); return; }
    if (!sectionName) { errors.push({ line, message: 'Section name is required' }); return; }
    let mobile9: string | null = null;
    if (gMobile) {
      mobile9 = normalizePhMobile(gMobile);
      if (!mobile9) { errors.push({ line, message: 'Guardian mobile must be a PH mobile number (09XXXXXXXXX)' }); return; }
      if (!gName) { errors.push({ line, message: 'Guardian name is required when a mobile number is given' }); return; }
    }
    seen.add(lrn);
    rows.push({
      line, lrn, lastName, firstName, sectionName,
      guardianFullName: gName || null,
      guardianMobile9: mobile9,
      guardianRelationship: gRel || (gName ? 'Guardian' : null),
    });
  });
  return { rows, errors };
}

const YES = new Set(['yes', 'y', 'true', '1']);

export function parseTeacherCsv(text: string): { rows: TeacherRow[]; errors: CsvError[] } {
  const { data, missing, parseErrors } = parse(text, ['employee_id', 'full_name']);
  if (missing.length) return { rows: [], errors: [{ line: 1, message: `Missing column(s): ${missing.join(', ')}` }] };
  const rows: TeacherRow[] = [];
  const errors: CsvError[] = [...parseErrors];
  const seen = new Set<string>();
  data.forEach((raw, i) => {
    const line = i + 2;
    const employeeId = cell(raw, 'employee_id');
    const fullName = cell(raw, 'full_name');
    const email = cell(raw, 'email');
    if (!/^[A-Za-z0-9._-]{3,50}$/.test(employeeId)) { errors.push({ line, message: 'Employee ID must be 3–50 letters, numbers, dot, dash or underscore' }); return; }
    if (isLrn(employeeId) || normalizePhMobile(employeeId)) { errors.push({ line, message: 'Employee ID must not look like an LRN or a mobile number' }); return; }
    const key = employeeId.toLowerCase();
    if (seen.has(key)) { errors.push({ line, message: 'Duplicate employee ID in file' }); return; }
    if (fullName.length < 2) { errors.push({ line, message: 'Full name is required' }); return; }
    if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { errors.push({ line, message: 'Email is not valid' }); return; }
    seen.add(key);
    rows.push({
      line, employeeId, fullName,
      position: cell(raw, 'position') || 'Teacher I',
      specialization: cell(raw, 'specialization') || null,
      isCrossLevel: YES.has(cell(raw, 'is_cross_level').toLowerCase()),
      email: email ? email.toLowerCase() : null,
    });
  });
  return { rows, errors };
}
