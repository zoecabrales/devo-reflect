// POST /api/error  { kind, message, stack, screen, build, userAgent }
//
// Takes a report of something that broke in the app. No sign-in (errors can
// happen before it), no account recorded. The report is cleaned again here
// (src/utils/errorReport.ts) and saved for the developer to read; see
// _lib/errorStore.ts for where, and the daily limit.

import { getPHTDateString } from "../src/utils/dailyVerse";
import { cleanReport } from "../src/utils/errorReport";
import { saveReport } from "./_lib/errorStore";

const MAX_BODY = 16_000;

const reply = (status: number) => new Response(null, { status });

export async function POST(request: Request): Promise<Response> {
  const text = await request.text();
  if (text.length > MAX_BODY) return reply(413);
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return reply(400);
  }
  const report = cleanReport(body);
  if (!report) return reply(400);
  // Also in the Vercel logs, for a quick look
  console.error(`app ${report.kind} on ${report.screen}: ${report.message}`);
  try {
    return reply((await saveReport(report, getPHTDateString())) ? 204 : 429);
  } catch (e) {
    console.error("could not save error report", e);
    return reply(500);
  }
}
