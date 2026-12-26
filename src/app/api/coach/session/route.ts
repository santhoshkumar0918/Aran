import { NextRequest, NextResponse } from "next/server";
import {
  COACH_SDK_PACKAGE,
  CoachSessionRequestSchema,
  CoachUpstreamError,
  createCoachSession,
} from "@/lib/sarvam-coach";

export const runtime = "nodejs";
export const maxDuration = 30;

/**
 * Creates a Billing Desk Pushback Coach session or returns HTTP 503 with
 * deterministic clause-cited fallback scripts when live coach credentials are absent.
 * Never exposes `SARVAM_API_KEY` in any response.
 */
export async function POST(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { error: "Request body must be valid JSON." },
      { status: 400 },
    );
  }

  const parsed = CoachSessionRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Invalid coach session payload.",
        issues: parsed.error.issues.map((issue) => ({
          path: issue.path.join("."),
          message: issue.message,
        })),
      },
      { status: 400 },
    );
  }

  try {
    const result = await createCoachSession(parsed.data);

    if (!result.configured) {
      return NextResponse.json(
        {
          configured: false,
          reason: result.reason,
          fallbackScript: result.fallbackScript,
          sdkPackage: COACH_SDK_PACKAGE,
        },
        { status: 503 },
      );
    }

    return NextResponse.json({
      configured: true,
      agentId: result.agentId,
      sessionToken: result.sessionToken,
      expiresAtIso: result.expiresAtIso,
      systemContext: result.systemContext,
      fallbackScript: result.fallbackScript,
      sdkPackage: COACH_SDK_PACKAGE,
    });
  } catch (error) {
    if (error instanceof CoachUpstreamError) {
      return NextResponse.json(
        {
          configured: true,
          error: error.message,
          code: "COACH_UPSTREAM_ERROR",
          upstreamStatus: error.statusCode,
          fallbackScript: error.fallbackScript,
          sdkPackage: COACH_SDK_PACKAGE,
        },
        { status: 502 },
      );
    }

    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Unexpected server error while starting coach session.",
      },
      { status: 500 },
    );
  }
}
