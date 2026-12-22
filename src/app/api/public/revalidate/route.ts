import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { isAdminRequest } from "@/lib/firebase/server-auth";

export async function POST(request: Request) {
  if (!(await isAdminRequest(request))) {
    return NextResponse.json({ ok: false, error: "forbidden" }, { status: 403 });
  }

  const paths = [
    "/",
    "/blog",
    "/tools",
    "/guides",
    "/specialties",
    "/sitemap.xml",
    "/blog/sitemap.xml",
  ];
  for (const path of paths) {
    try { revalidatePath(path); } catch { /* المسار قد لا يكون مبنيًا بعد */ }
  }

  return NextResponse.json({ ok: true, revalidated: paths });
}
