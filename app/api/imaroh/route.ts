import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { IMAROH_APPS_SCRIPT_URL } from "@/lib/api";
import { ADMIN_COOKIE_NAME, verifySessionToken } from "@/lib/auth";

const ALLOWED_ACTIONS = new Set([
  "tambahKas",
  "editKas",
  "hapusKas",
  "tambahInventaris",
  "editInventaris",
  "hapusInventaris",
  "tambahKajian",
  "editKajian",
  "hapusKajian",
  "updateProfil",
]);

const ALLOWED_GET_ACTIONS = new Set(["all", "profil", "kas", "inventaris", "kajian"]);

interface ServerCacheEntry {
  expiresAt: number;
  staleUntil: number;
  payload: Record<string, unknown>;
}

const SERVER_GET_CACHE = new Map<string, ServerCacheEntry>();
const IN_FLIGHT_GET = new Map<string, Promise<Record<string, unknown>>>();
const SERVER_CACHE_TTL_MS = 30_000; // 30 detik fresh
const SERVER_STALE_WINDOW_MS = 90_000; // 90 detik toleransi stale saat revalidasi

function resolveScriptUrl(): string {
  return (
    process.env.APPS_SCRIPT_URL ||
    process.env.IMAROH_APPS_SCRIPT_URL ||
    IMAROH_APPS_SCRIPT_URL ||
    ""
  );
}

async function fetchFromAppsScriptGet(action: string): Promise<Record<string, unknown>> {
  const existing = IN_FLIGHT_GET.get(action);
  if (existing) return existing;

  const task = (async (): Promise<Record<string, unknown>> => {
    try {
      const scriptUrl = resolveScriptUrl();
      if (!scriptUrl) {
        return {
          status: "error",
          message: "APPS_SCRIPT_URL belum dikonfigurasi.",
          kas: [],
          inventaris: [],
          kajian: [],
          profil: [],
        };
      }

      const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
      const timer = controller ? setTimeout(() => controller.abort(), 8_000) : null;

      try {
        const url = `${scriptUrl}?action=${encodeURIComponent(action)}`;
        const res = await fetch(url, {
          method: "GET",
          redirect: "follow",
          cache: "no-store",
          signal: controller?.signal,
        });

        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }

        const data = (await res.json()) as Record<string, unknown>;
        return {
          ...data,
          kas: Array.isArray(data?.kas) ? data.kas : [],
          inventaris: Array.isArray(data?.inventaris) ? data.inventaris : [],
          kajian: Array.isArray(data?.kajian) ? data.kajian : [],
          profil: Array.isArray(data?.profil) ? data.profil : [],
        };
      } finally {
        if (timer) clearTimeout(timer);
      }
    } catch {
      return {
        status: "error",
        message: "Gagal memuat data dari Google Sheets.",
        kas: [],
        inventaris: [],
        kajian: [],
        profil: [],
      };
    } finally {
      IN_FLIGHT_GET.delete(action);
    }
  })();

  IN_FLIGHT_GET.set(action, task);
  return task;
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const rawAction = String(searchParams.get("action") || "all").trim().toLowerCase();
  const action = ALLOWED_GET_ACTIONS.has(rawAction) ? rawAction : "all";

  const now = Date.now();
  const cached = SERVER_GET_CACHE.get(action);

  if (cached && now < cached.expiresAt) {
    return NextResponse.json(cached.payload, {
      status: 200,
      headers: {
        "Cache-Control": "public, s-maxage=30, stale-while-revalidate=90",
        "X-Imaroh-Cache": "HIT",
      },
    });
  }

  if (cached && now < cached.staleUntil) {
    fetchFromAppsScriptGet(action)
      .then((fresh) => {
        if (fresh.status !== "error") {
          const ts = Date.now();
          SERVER_GET_CACHE.set(action, {
            expiresAt: ts + SERVER_CACHE_TTL_MS,
            staleUntil: ts + SERVER_CACHE_TTL_MS + SERVER_STALE_WINDOW_MS,
            payload: fresh,
          });
        }
      })
      .catch(() => {});

    return NextResponse.json(cached.payload, {
      status: 200,
      headers: {
        "Cache-Control": "public, s-maxage=30, stale-while-revalidate=90",
        "X-Imaroh-Cache": "STALE",
      },
    });
  }

  const fresh = await fetchFromAppsScriptGet(action);
  if (fresh.status !== "error") {
    const ts = Date.now();
    SERVER_GET_CACHE.set(action, {
      expiresAt: ts + SERVER_CACHE_TTL_MS,
      staleUntil: ts + SERVER_CACHE_TTL_MS + SERVER_STALE_WINDOW_MS,
      payload: fresh,
    });
  }

  return NextResponse.json(fresh, {
    status: fresh.status === "error" ? 502 : 200,
    headers: {
      "Cache-Control":
        fresh.status === "error"
          ? "no-store"
          : "public, s-maxage=30, stale-while-revalidate=90",
      "X-Imaroh-Cache": "MISS",
    },
  });
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as Record<string, unknown>;
    const action = String(body?.action || "").trim();

    if (!ALLOWED_ACTIONS.has(action)) {
      return NextResponse.json(
        { ok: false, error: "Action tidak dikenali atau tidak diizinkan." },
        { status: 400 }
      );
    }

    const cookieStore = await cookies();
    const rawSessionCookie = cookieStore.get(ADMIN_COOKIE_NAME)?.value;
    const session = verifySessionToken(rawSessionCookie);
    const sessionEmail = session?.email ? session.email.trim().toLowerCase() : "";

    const scriptUrl = resolveScriptUrl();

    if (!scriptUrl) {
      return NextResponse.json(
        { ok: false, error: "APPS_SCRIPT_URL belum dikonfigurasi." },
        { status: 500 }
      );
    }

    const secret =
      process.env.APPS_SCRIPT_SECRET ||
      process.env.API_SECRET ||
      process.env.IMAROH_API_SECRET ||
      "";

    if (!secret) {
      return NextResponse.json(
        { ok: false, error: "APPS_SCRIPT_SECRET belum dikonfigurasi di environment server." },
        { status: 500 }
      );
    }

    const requestedPencatat =
      typeof body?.pencatat === "string" ? body.pencatat.trim().toLowerCase() : "";
    const resolvedPencatat =
      sessionEmail ||
      (requestedPencatat && requestedPencatat !== "admin dkm" ? requestedPencatat : "Admin DKM");

    const forwardPayload: Record<string, unknown> = {
      ...body,
      action,
      secret,
    };

    if (action === "tambahKas" || action === "editKas") {
      forwardPayload.pencatat = resolvedPencatat;
    }

    const gasResponse = await fetch(scriptUrl, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=UTF-8" },
      body: JSON.stringify(forwardPayload),
      redirect: "follow",
      cache: "no-store",
    });

    const rawText = await gasResponse.text();
    let parsed: { status?: string; message?: string; id?: string } | null = null;
    try {
      parsed = JSON.parse(rawText);
    } catch {
      parsed = null;
    }

    if (!gasResponse.ok) {
      return NextResponse.json(
        { ok: false, error: `Google Apps Script merespons HTTP ${gasResponse.status}.` },
        { status: 502 }
      );
    }

    if (!parsed || parsed.status !== "success") {
      return NextResponse.json(
        {
          ok: false,
          error: parsed?.message || "Google Apps Script menolak atau gagal memproses permintaan.",
        },
        { status: 400 }
      );
    }

    SERVER_GET_CACHE.clear();

    return NextResponse.json({
      ok: true,
      message: parsed.message || "Berhasil disimpan ke Google Sheets.",
      id: parsed.id,
      pencatat: resolvedPencatat,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Gagal menghubungi server database.";
    return NextResponse.json({ ok: false, error: msg }, { status: 500 });
  }
}
