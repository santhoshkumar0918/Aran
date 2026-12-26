import { AranWorkbench } from "@/components/AranWorkbench";
import { isSarvamConfigured } from "@/lib/server/sarvam-doc-ai";

export const dynamic = "force-dynamic";

export default function HomePage() {
  const defaultFiledDateIso = new Date().toISOString().slice(0, 10);

  return (
    <AranWorkbench
      sarvamConfigured={isSarvamConfigured()}
      defaultFiledDateIso={defaultFiledDateIso}
    />
  );
}
