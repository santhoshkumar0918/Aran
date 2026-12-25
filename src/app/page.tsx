import { AranWorkbench } from "@/components/AranWorkbench";
import { isSarvamConfigured } from "@/lib/server/sarvam-doc-ai";

export const dynamic = "force-dynamic";

export default function HomePage() {
  return <AranWorkbench sarvamConfigured={isSarvamConfigured()} />;
}
