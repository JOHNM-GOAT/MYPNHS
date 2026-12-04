/** '+639171234521' → '0917 ••• 4521' */
export function maskMobile(e164: string | null): string {
  if (!e164) return '—';
  const local = `0${e164.slice(3)}`;
  return `${local.slice(0, 4)} ••• ${local.slice(-4)}`;
}
