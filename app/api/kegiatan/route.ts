import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { ADMIN_COOKIE_NAME, verifySessionToken } from "@/lib/auth";
import { validateKegiatanPayload } from "@/lib/kegiatan";

const KEGIATAN_COLUMNS =
  "id, judul, status, ringkasan, foto_url, petugas, tampil_publik, tanggal_update";

function getSupabaseClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
  const key =
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    "";
  if (!url || !key) return null;
  return createClient(url, key, { auth: { persistSession: false } });
}

async function getAdminSession() {
  const cookieStore = await cookies();
  const raw = cookieStore.get(ADMIN_COOKIE_NAME)?.value;
  return verifySessionToken(raw);
}

export async function GET(request: Request) {
  const supabase = getSupabaseClient();
  if (!supabase) {
    return NextResponse.json(
      { ok: false, error: "Konfigurasi Supabase belum tersedia." },
      { status: 500 }
    );
  }

  const { searchParams } = new URL(request.url);
  const includeDraft = searchParams.get("all") === "1";

  if (includeDraft) {
    const session = await getAdminSession();
    if (!session) {
      return NextResponse.json(
        { ok: false, error: "Sesi admin tidak valid." },
        { status: 401 }
      );
    }
  }

  let query = supabase
    .from("imaroh_berita_kegiatan")
    .select(KEGIATAN_COLUMNS)
    .order("tanggal_update", { ascending: false })
    .order("created_at", { ascending: false });

  if (!includeDraft) {
    const rawLimit = Number(searchParams.get("limit") || 6);
    const safeLimit = Number.isFinite(rawLimit)
      ? Math.min(50, Math.max(1, Math.trunc(rawLimit)))
      : 6;
    query = query.eq("tampil_publik", true).limit(safeLimit);
  }

  const { data, error } = await query;
  if (error) {
    return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true, items: data || [] });
}

export async function POST(request: Request) {
  try {
    const session = await getAdminSession();
    if (!session) {
      return NextResponse.json(
        { ok: false, error: "Tidak diizinkan. Silakan login ulang sebagai admin." },
        { status: 401 }
      );
    }

    const supabase = getSupabaseClient();
    if (!supabase) {
      return NextResponse.json(
        { ok: false, error: "Konfigurasi Supabase belum tersedia." },
        { status: 500 }
      );
    }

    let body: Record<string, unknown>;
    try {
      body = (await request.json()) as Record<string, unknown>;
    } catch {
      return NextResponse.json(
        { ok: false, error: "Format JSON permintaan tidak valid." },
        { status: 400 }
      );
    }

    const action = String(body?.action || "").trim();

    if (action === "delete") {
      const id = String(body?.id || "").trim();
      if (!id) {
        return NextResponse.json(
          { ok: false, error: "ID kabar kegiatan wajib diisi." },
          { status: 400 }
        );
      }

      const { error } = await supabase
        .from("imaroh_berita_kegiatan")
        .delete()
        .eq("id", id);

      if (error) {
        return NextResponse.json({ ok: false, error: error.message }, { status: 400 });
      }

      return NextResponse.json({ ok: true, message: "Kabar kegiatan dihapus." });
    }

    if (action === "togglePublik") {
      const id = String(body?.id || "").trim();
      if (!id) {
        return NextResponse.json(
          { ok: false, error: "ID kabar kegiatan wajib diisi." },
          { status: 400 }
        );
      }
      if (typeof body?.tampil_publik !== "boolean") {
        return NextResponse.json(
          { ok: false, error: "Nilai tampil_publik wajib berupa boolean." },
          { status: 400 }
        );
      }

      const { error } = await supabase
        .from("imaroh_berita_kegiatan")
        .update({
          tampil_publik: body.tampil_publik,
          updated_at: new Date().toISOString(),
        })
        .eq("id", id);

      if (error) {
        return NextResponse.json({ ok: false, error: error.message }, { status: 400 });
      }

      return NextResponse.json({
        ok: true,
        tampil_publik: body.tampil_publik,
        message: body.tampil_publik
          ? "Kabar kegiatan ditayangkan di publik."
          : "Kabar kegiatan disembunyikan dari publik.",
      });
    }

    const validation = validateKegiatanPayload(body);
    if (!validation.ok) {
      return NextResponse.json({ ok: false, error: validation.error }, { status: 400 });
    }

    const payload = {
      ...validation.data,
      updated_at: new Date().toISOString(),
    };

    const id = String(body?.id || "").trim();
    if (id) {
      const { error } = await supabase
        .from("imaroh_berita_kegiatan")
        .update(payload)
        .eq("id", id);

      if (error) {
        return NextResponse.json({ ok: false, error: error.message }, { status: 400 });
      }

      return NextResponse.json({
        ok: true,
        message: "Kabar kegiatan berhasil diperbarui.",
      });
    }

    const { error } = await supabase.from("imaroh_berita_kegiatan").insert([payload]);
    if (error) {
      return NextResponse.json({ ok: false, error: error.message }, { status: 400 });
    }

    return NextResponse.json({
      ok: true,
      message: "Kabar kegiatan baru berhasil disimpan.",
    });
  } catch (err) {
    const msg =
      err instanceof Error ? err.message : "Gagal memproses data kabar kegiatan.";
    return NextResponse.json({ ok: false, error: msg }, { status: 500 });
  }
}
