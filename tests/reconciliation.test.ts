import { describe, it } from "node:test";
import { strict as assert } from "node:assert";
import { reconcilePaymentLines } from "../src/lib/reconciliation";
import type { PayLine } from "../src/lib/reports";
const row = (earnedCents: number, paidCents: number, balanceCents: number, divergenceCents = 0): PayLine => ({
  date: "2026-12-06", memberId: "a", name: "Teste", role: "Garçom", earnedCents, paidCents,
  balanceCents, divergenceCents, dueDate: "2026-12-09", status: "pendente", hasEstimates: false, payments: [],
});
describe("conferência financeira (somente leitura)", () => {
  it("reconcilia pagamento pendente", () => {
    const result = reconcilePaymentLines([row(25000, 0, 25000)]);
    assert.equal(result.differenceCents, 0);
    assert.deepEqual(result.warnings, []);
  });
  it("reconcilia pagamento parcial", () => {
    const result = reconcilePaymentLines([row(25000, 10000, 15000)]);
    assert.equal(result.differenceCents, 0);
  });
  it("sinaliza pagamento acima do devido, preservando histórico", () => {
    const result = reconcilePaymentLines([row(25000, 27000, 0, 2000)]);
    assert.equal(result.excessCents, 2000);
    assert.equal(result.differenceCents, 0);
    assert.equal(result.warnings.length, 1);
  });
  it("detecta divergência nos campos", () => {
    const result = reconcilePaymentLines([row(25000, 10000, 10000)]);
    assert.equal(result.differenceCents, 5000);
    assert.equal(result.inconsistentLines, 1);
  });
});
