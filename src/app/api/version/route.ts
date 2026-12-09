/* بصمة البناء الجاري على الخادم — انظر `VersionGuard`. لا تُخزَّن أبداً. */
export const dynamic = "force-dynamic";

export function GET() {
  return new Response(process.env.BZ_BUILD ?? "", {
    headers: { "Cache-Control": "no-store", "Content-Type": "text/plain" },
  });
}
