import irdaiPack from "@/data/rules/irdai-consumables.json";
import nppaPack from "@/data/rules/nppa-ceilings.json";
import sampleBillRaw from "@/data/samples/sample-cardiac-bill.json";
import { AuditLedgerClient } from "@/components/audit-ledger-client";
import {
  AUDIT_ENGINE_VERSION,
  runDeterministicAudit,
} from "@/lib/audit/rule-engine";
import { isSarvamConfigured } from "@/lib/server/sarvam-doc-ai";
import { ExtractedBillSchema } from "@/lib/types";

export const dynamic = "force-dynamic";

export default function HomePage() {
  const sampleBill = ExtractedBillSchema.parse(sampleBillRaw);
  const initialReport = runDeterministicAudit(sampleBill);

  return (
    <AuditLedgerClient
      health={{
        sarvamConfigured: isSarvamConfigured(),
        engineVersion: AUDIT_ENGINE_VERSION,
        irdaiVersion: irdaiPack.version,
        irdaiCount: irdaiPack.items.length,
        nppaVersion: nppaPack.version,
        nppaCount: nppaPack.items.length,
      }}
      initialReport={initialReport}
    />
  );
}
