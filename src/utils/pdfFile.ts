/** Limite de tamanho do PDF da carteirinha CRM (Signup e CrmValidation). */
export const MAX_PDF_SIZE_BYTES = 5 * 1024 * 1024; // 5MB

/** Aceita MIME application/pdf OU nome terminando em .pdf (case-insensitive). */
export function isPdfFile(file: Pick<File, 'type' | 'name'>): boolean {
  const hasPdfMime = file.type === 'application/pdf';
  const hasPdfExtension = file.name.toLowerCase().endsWith('.pdf');
  return hasPdfMime || hasPdfExtension;
}
