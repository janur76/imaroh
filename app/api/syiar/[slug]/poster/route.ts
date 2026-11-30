import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { DEFAULT_SYIAR_PROGRAMS, SyiarProgramRecord } from "@/lib/syiar";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function extractGoogleDriveId(rawUrl: string): string | null {
  const trimmed = String(rawUrl || "").trim();
  if (!trimmed) return null;

  // Format: https://drive.google.com/file/d/<ID>/view... atau /d/<ID>/
  const filePathMatch = trimmed.match(/\/file\/d\/([a-zA-Z0-9_-]{10,})/);
  if (filePathMatch?.[1]) return filePathMatch[1];

  // Format: https://lh3.googleusercontent.com/d/<ID> atau /d/<ID>=...
  const lh3Match = trimmed.match(/googleusercontent\.com\/d\/([a-zA-Z0-9_-]{10,})/);
  if (lh3Match?.[1]) return lh3Match[1];

  // Format: https://drive.google.com/open?id=<ID> atau ?id=<ID>
  try {
    const parsed = new URL(trimmed);
    const idParam = parsed.searchParams.get("id");
    if (idParam && /^[a-zA-Z0-9_-]{10,}$/.test(idParam)) {
      return idParam;
    }
  } catch {
    // Abaikan jika bukan URL valid
  }

  return null;
}

async function resolvePosterUrlBySlug(slug: string): Promise<string> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "";

  if (url && key) {
    try {
      const supabase = createClient(url, key, { auth: { persistSession: false } });
      const { data, error } = await supabase
        .from("syiar_program")
        .select("poster_url")
        .eq("slug", slug)
        .eq("tampil_publik", true)
        .maybeSingle();

      if (!error && data && (data as Partial<SyiarProgramRecord>).poster_url) {
        return String((data as Partial<SyiarProgramRecord>).poster_url).trim();
      }
    } catch (err) {
      console.error("Gagal mengambil poster_url dari Supabase:", err);
    }
  }

  const fallback = DEFAULT_SYIAR_PROGRAMS.find((item) => item.slug === slug);
  return fallback?.poster_url || "/kajian-rutin.jpg";
}

function buildFetchCandidates(posterUrl: string, origin: string): string[] {
  const clean = String(posterUrl || "").trim();
  const candidates: string[] = [];

  const driveId = extractGoogleDriveId(clean);
  if (driveId) {
    candidates.push(`https://lh3.googleusercontent.com/d/${driveId}`);
    candidates.push(`https://drive.google.com/uc?export=view&id=${driveId}`);
    candidates.push(`https://drive.usercontent.google.com/download?id=${driveId}&export=view`);
  }

  if (clean.startsWith("http://") || clean.startsWith("https://")) {
    candidates.push(clean);
  } else if (clean.startsWith("/")) {
    candidates.push(`${origin}${clean}`);
  }

  candidates.push(`${origin}/kajian-rutin.jpg`);
  return Array.from(new Set(candidates));
}

export async function GET(
  request: Request,
  context: { params: Promise<{ slug: string }> }
) {
  try {
    const { slug } = await context.params;
    const cleanSlug = decodeURIComponent(String(slug || "").trim());
    const requestUrl = new URL(request.url);
    const origin = requestUrl.origin;

    const rawPosterUrl = await resolvePosterUrlBySlug(cleanSlug);
    const candidates = buildFetchCandidates(rawPosterUrl, origin);

    for (const candidateUrl of candidates) {
      try {
        const res = await fetch(candidateUrl, {
          headers: {
            "User-Agent":
              "Mozilla/5.0 (compatible; ImarohPosterProxy/1.0; +https://imaroh.kalibu.id)",
            Accept: "image/*,*/*;q=0.8",
          },
          cache: "no-store",
        });

        if (!res.ok) continue;

        const contentType = (res.headers.get("content-type") || "").toLowerCase();
        const arrayBuffer = await res.arrayBuffer();

        // Pastikan benar-benar gambar (bukan halaman HTML login/error Google Drive)
        if (
          arrayBuffer.byteLength > 200 &&
          (contentType.startsWith("image/") ||
            (!contentType.includes("text/html") && arrayBuffer.byteLength > 2048))
        ) {
          const finalType = contentType.startsWith("image/")
            ? contentType.split(";")[0]
            : "image/jpeg";

          return new NextResponse(arrayBuffer, {
            status: 200,
            headers: {
              "Content-Type": finalType,
              "Cache-Control": "public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800",
              "X-Content-Type-Options": "nosniff",
            },
          });
        }
      } catch {
        continue;
      }
    }

    return NextResponse.redirect(`${origin}/kajian-rutin.jpg`, { status: 302 });
  } catch (error) {
    console.error("Error di proxy poster syiar:", error);
    const origin = new URL(request.url).origin;
    return NextResponse.redirect(`${origin}/kajian-rutin.jpg`, { status: 302 });
  }
}
