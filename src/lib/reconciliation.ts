import type { PayLine } from "./reports";

/** Conferência somente leitura. Não grava nem corrige registros automaticamente. */
export interface ReconciliationResult {
  earnedCents: number;
  paidCents: number;
  balanceCents: number;
  excessCents: number;
  differenceCents: number;
  inconsistentLines: number;
  warnings: string[];
}

export function reconcilePaymentLines(lines: PayLine[]): ReconciliationResult {
  let earnedCents = 0;
  let paidCents = 0;
  let balanceCents = 0;
  let excessCents = 0;
  let inconsistentLines = 0;
  const warnings: string[] = [];
  for (const line of lines) {
    earnedCents += line.earnedCents;
    paidCents += line.paidCents;
    balanceCents += line.balanceCents;
    excessCents += line.divergenceCents;
    const expected = line.paidCents + line.balanceCents - line.divergenceCents;
    const inconsistent = expected !== line.earnedCents ||
      [line.earnedCents, line.paidCents, line.balanceCents, line.divergenceCents]
        .some((n) => !Number.isSafeInteger(n) || n < 0);
    if (inconsistent) {
      inconsistentLines++;
      warnings.push(`Confira o lançamento de ${line.name} em ${line.date}: valores não conciliados.`);
    }
    if (line.divergenceCents > 0) {
      warnings.push(`${line.name} em ${line.date}: pagamento excede o devido em ${
        (line.divergenceCents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })
      }.`);
    }
  }
  return {
    earnedCents, paidCents, balanceCents, excessCents,
    differenceCents: earnedCents - (paidCents + balanceCents - excessCents),
    inconsistentLines, warnings,
  };
}
