import { NextResponse } from "next/server";
import irdaiPack from "@/data/rules/irdai-consumables.json";
import nppaPack from "@/data/rules/nppa-ceilings.json";
import { AUDIT_ENGINE_VERSION } from "@/lib/audit/rule-engine";
import { isSarvamConfigured } from "@/lib/server/sarvam-doc-ai";

export const runtime = "nodejs";

export async function GET() {
  return NextResponse.json({
    ok: true,
    phase: 1,
    engineVersion: AUDIT_ENGINE_VERSION,
    sarvamConfigured: isSarvamConfigured(),
    rulePacks: {
      irdai: {
        version: irdaiPack.version,
        itemCount: irdaiPack.items.length,
        circularRef: irdaiPack.circularRef,
      },
      nppa: {
        version: nppaPack.version,
        itemCount: nppaPack.items.length,
      },
    },
  });
}
