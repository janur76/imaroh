import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { ADMIN_COOKIE_NAME, verifySessionToken } from "@/lib/auth";
import { normalizeDriveImageUrl, slugifySyiar } from "@/lib/syiar";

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
      return NextResponse.json({ ok: false, error: "Sesi admin tidak valid." }, { status: 401 });
    }
  }

  let query = supabase
    .from("phbi_agenda")
    .select("*")
    .order("urutan", { ascending: true })
    .order("created_at", { ascending: true });

  if (!includeDraft) {
    query = query.eq("tampil_publik", true);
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

    const body = (await request.json()) as Record<string, unknown>;
    const action = String(body.action || "").trim();

    if (action === "delete") {
      const id = String(body.id || "").trim();
      if (!id) {
        return NextResponse.json({ ok: false, error: "ID agenda PHBI wajib diisi." }, { status: 400 });
      }
      const { error } = await supabase.from("phbi_agenda").delete().eq("id", id);
      if (error) {
        return NextResponse.json({ ok: false, error: error.message }, { status: 400 });
      }
      return NextResponse.json({ ok: true, message: "Agenda PHBI berhasil dihapus." });
    }

    if (action === "setPriority") {
      const id = String(body.id || "").trim();
      if (!id) {
        return NextResponse.json({ ok: false, error: "ID agenda PHBI wajib diisi." }, { status: 400 });
      }

      const { data: allRows, error: fetchErr } = await supabase
        .from("phbi_agenda")
        .select("id, urutan, tampil_publik, created_at")
        .order("urutan", { ascending: true })
        .order("created_at", { ascending: true });

      if (fetchErr) {
        return NextResponse.json({ ok: false, error: fetchErr.message }, { status: 400 });
      }

      const target = (allRows || []).find((r) => String(r.id) === id);
      if (!target) {
        return NextResponse.json({ ok: false, error: "Agenda PHBI tidak ditemukan." }, { status: 404 });
      }

      const nowIso = new Date().toISOString();

      // Jadikan target sebagai urutan #1 dan pastikan tayang publik
      const { error: updateTargetErr } = await supabase
        .from("phbi_agenda")
        .update({
          urutan: 1,
          tampil_publik: true,
          updated_by: session.email,
          updated_at: nowIso,
        })
        .eq("id", id);

      if (updateTargetErr) {
        return NextResponse.json({ ok: false, error: updateTargetErr.message }, { status: 400 });
      }

      // Rapikan urutan item lain yang berstatus tayang publik agar mulai dari #2
      const others = (allRows || []).filter((r) => String(r.id) !== id && r.tampil_publik !== false);
      for (let i = 0; i < others.length; i++) {
        const nextOrder = i + 2;
        if (Number(others[i].urutan) !== nextOrder) {
          const { error: shiftErr } = await supabase
            .from("phbi_agenda")
            .update({
              urutan: nextOrder,
              updated_by: session.email,
              updated_at: nowIso,
            })
            .eq("id", others[i].id);

          if (shiftErr) {
            return NextResponse.json({ ok: false, error: shiftErr.message }, { status: 400 });
          }
        }
      }

      return NextResponse.json({
        ok: true,
        message: "Agenda berhasil ditetapkan sebagai prioritas utama (#1).",
      });
    }

    const judul = String(body.judul || "").trim();
    if (!judul) {
      return NextResponse.json({ ok: false, error: "Judul agenda PHBI wajib diisi." }, { status: 400 });
    }

    const rawSlug = String(body.slug || "").trim() || judul;
    const slug = slugifySyiar(rawSlug);
    if (!slug) {
      return NextResponse.json({ ok: false, error: "Slug tidak valid." }, { status: 400 });
    }

    const labelKas = String(body.label_kas || "[PHBI]").trim() || "[PHBI]";
    const catatanDanaDefault = `Seluruh pemasukan dan pembiayaan acara dicatat pada mutasi kas dengan label ${labelKas} agar saldo kas operasional utama tetap bersih dan mudah ditelusuri.`;

    const record = {
      slug,
      label_atas: String(body.label_atas || "Syiar Masjid Baitul Mu'minin").trim(),
      badge_tanggal: String(body.badge_tanggal || "").trim(),
      tag_peringatan: String(body.tag_peringatan || "").trim(),
      tag_lokasi: String(body.tag_lokasi || "Citra Mandiri Regency").trim(),
      judul,
      deskripsi: String(body.deskripsi || "").trim(),
      poster_url: normalizeDriveImageUrl(String(body.poster_url || "/phbi_isra.jpg")),
      waktu_utama: String(body.waktu_utama || "").trim(),
      waktu_catatan: String(body.waktu_catatan || "Jadwal rinci mengikuti penetapan takmir").trim(),
      lokasi_utama: String(body.lokasi_utama || "Masjid Baitul Mu'minin").trim(),
      lokasi_catatan: String(
        body.lokasi_catatan || "Citra Mandiri Regency • Baitul Mu'minin Young"
      ).trim(),
      label_kas: labelKas,
      catatan_dana: String(body.catatan_dana || "").trim() || catatanDanaDefault,
      urutan: Number.isFinite(Number(body.urutan)) ? Number(body.urutan) : 1,
      tampil_publik: body.tampil_publik !== false,
      updated_by: session.email,
      updated_at: new Date().toISOString(),
    };

    const id = String(body.id || "").trim();
    if (id) {
      const { error } = await supabase.from("phbi_agenda").update(record).eq("id", id);
      if (error) {
        return NextResponse.json({ ok: false, error: error.message }, { status: 400 });
      }
      return NextResponse.json({ ok: true, message: "Agenda PHBI berhasil diperbarui." });
    }

    const { error } = await supabase.from("phbi_agenda").insert(record);
    if (error) {
      return NextResponse.json({ ok: false, error: error.message }, { status: 400 });
    }
    return NextResponse.json({ ok: true, message: "Agenda PHBI baru berhasil ditambahkan." });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Gagal memproses data PHBI.";
    return NextResponse.json({ ok: false, error: msg }, { status: 500 });
  }
}
