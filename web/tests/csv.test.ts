import { describe, expect, it } from 'vitest';
import { parseLearnerCsv, parseTeacherCsv } from '@/lib/accounts/csv';

const HEADER = 'lrn,last_name,first_name,section_name,guardian_full_name,guardian_mobile,guardian_relationship';

describe('parseLearnerCsv', () => {
  it('parses valid rows (with BOM) and normalizes mobiles', () => {
    const text = `﻿${HEADER}\n136512120001,Agbayani,Rhea,11 – STEM A,Rosa Agbayani,0917 123 4567,Mother\n136512120002,Dumlao,Arvin,11 – STEM A,,,\n`;
    const { rows, errors } = parseLearnerCsv(text);
    expect(errors).toEqual([]);
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({ line: 2, lrn: '136512120001', firstName: 'Rhea', guardianMobile9: '9171234567', guardianRelationship: 'Mother' });
    expect(rows[1]).toMatchObject({ line: 3, guardianFullName: null, guardianMobile9: null });
  });
  it('reports bad LRNs, duplicates, missing names and bad mobiles with line numbers', () => {
    const text = [
      HEADER,
      '12345,A,B,S1,,,',
      '136512120001,A,B,S1,,,',
      '136512120001,A,B,S1,,,',
      '136512120003,,B,S1,,,',
      '136512120004,A,B,S1,Juan,0817 000 0000,Father',
      '136512120005,A,B,S1,,09171234567,',
    ].join('\n');
    const { errors } = parseLearnerCsv(text);
    expect(errors).toEqual([
      { line: 2, message: 'LRN must be exactly 12 digits' },
      { line: 4, message: 'Duplicate LRN in file' },
      { line: 5, message: 'First and last name are required' },
      { line: 6, message: 'Guardian mobile must be a PH mobile number (09XXXXXXXXX)' },
      { line: 7, message: 'Guardian name is required when a mobile number is given' },
    ]);
  });
  it('rejects files missing required columns', () => {
    expect(parseLearnerCsv('lrn,first_name\n136512120001,A').errors[0].message).toMatch(/Missing column/);
  });
});

describe('parseTeacherCsv', () => {
  it('parses teachers and yes/no flags', () => {
    const text = 'employee_id,full_name,position,specialization,is_cross_level,email\nT-0147,Liza Calucag,Teacher II,Oral Communication,yes,\nT-0148,Noel Fontanilla,Head Teacher III,ICT,no,noel@deped.gov.ph\n';
    const { rows, errors } = parseTeacherCsv(text);
    expect(errors).toEqual([]);
    expect(rows[0]).toMatchObject({ employeeId: 'T-0147', isCrossLevel: true, email: null });
    expect(rows[1]).toMatchObject({ isCrossLevel: false, email: 'noel@deped.gov.ph' });
  });
  it('rejects LRN-like employee IDs and duplicate IDs', () => {
    const text = 'employee_id,full_name\n136512120001,A B\nT-1,A B\nt-1,C D\n';
    expect(parseTeacherCsv(text).errors).toEqual([
      { line: 2, message: 'Employee ID must not look like an LRN or a mobile number' },
      { line: 4, message: 'Duplicate employee ID in file' },
    ]);
  });
});
