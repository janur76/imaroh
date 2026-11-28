import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { ADMIN_COOKIE_NAME, verifySessionToken } from "@/lib/auth";
import {
  buildWhatsAppLink,
  InfoUtamaItem,
  KontakWaItem,
  normalizeDriveImageUrl,
  PaketQurbanItem,
  slugifySyiar,
} from "@/lib/syiar";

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

function sanitizeArray<T>(input: unknown, mapper: (item: any) => T | null): T[] {
  if (!Array.isArray(input)) return [];
  return input.map(mapper).filter((v): v is T => v !== null);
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
    .from("syiar_program")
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
        return NextResponse.json({ ok: false, error: "ID program wajib diisi." }, { status: 400 });
      }
      const { error } = await supabase.from("syiar_program").delete().eq("id", id);
      if (error) {
        return NextResponse.json({ ok: false, error: error.message }, { status: 400 });
      }
      return NextResponse.json({ ok: true, message: "Program syiar berhasil dihapus." });
    }

    const judul = String(body.judul || "").trim();
    if (!judul) {
      return NextResponse.json({ ok: false, error: "Judul program wajib diisi." }, { status: 400 });
    }

    const rawSlug = String(body.slug || "").trim() || judul;
    const slug = slugifySyiar(rawSlug);
    if (!slug) {
      return NextResponse.json({ ok: false, error: "Slug tidak valid." }, { status: 400 });
    }

    const infoUtama = sanitizeArray<InfoUtamaItem>(body.info_utama, (row) => {
      const label = String(row?.label || "").trim();
      const nilai = String(row?.nilai || "").trim();
      if (!label && !nilai) return null;
      return { label: label || "Info", nilai };
    });

    const paketList = sanitizeArray<PaketQurbanItem>(body.paket_list, (row) => {
      const kode = String(row?.kode || "").trim();
      const judulPaket = String(row?.judul || "").trim();
      const nominal = String(row?.nominal || "").trim();
      const keterangan = String(row?.keterangan || "").trim();
      if (!kode && !judulPaket && !nominal) return null;
      return { kode: kode || "PAKET", judul: judulPaket, nominal, keterangan };
    });

    const kontakWa = sanitizeArray<KontakWaItem>(body.kontak_wa, (row) => {
      const nama = String(row?.nama || "").trim();
      const nomorTampil = String(row?.nomorTampil || "").trim();
      if (!nama && !nomorTampil) return null;
      const customLink = String(row?.waLink || "").trim();
      const waLink = customLink.startsWith("http")
        ? customLink
        : buildWhatsAppLink(nomorTampil, nama, judul);
      return { nama: nama || "Panitia", nomorTampil, waLink };
    });

    const galeriFoto = sanitizeArray<string>(body.galeri_foto, (raw) => {
      const clean = normalizeDriveImageUrl(String(raw || ""));
      return clean || null;
    });

    const record = {
      slug,
      badge: String(body.badge || "Syiar Masjid").trim(),
      judul,
      subjudul: String(body.subjudul || "").trim(),
      ringkasan: String(body.ringkasan || "").trim(),
      deskripsi: String(body.deskripsi || "").trim(),
      poster_url: normalizeDriveImageUrl(String(body.poster_url || "")),
      galeri_foto: galeriFoto,
      dalil_teks: String(body.dalil_teks || "").trim(),
      dalil_sumber: String(body.dalil_sumber || "").trim(),
      info_utama: infoUtama,
      paket_list: paketList,
      kontak_wa: kontakWa,
      urutan: Number.isFinite(Number(body.urutan)) ? Number(body.urutan) : 1,
      tampil_publik: body.tampil_publik !== false,
      updated_by: session.email,
      updated_at: new Date().toISOString(),
    };

    const id = String(body.id || "").trim();
    if (id) {
      const { error } = await supabase.from("syiar_program").update(record).eq("id", id);
      if (error) {
        return NextResponse.json({ ok: false, error: error.message }, { status: 400 });
      }
      return NextResponse.json({ ok: true, message: "Program syiar & qurban berhasil diperbarui." });
    }

    const { error } = await supabase.from("syiar_program").insert(record);
    if (error) {
      return NextResponse.json({ ok: false, error: error.message }, { status: 400 });
    }
    return NextResponse.json({ ok: true, message: "Program syiar & qurban baru berhasil ditambahkan." });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Gagal memproses data syiar.";
    return NextResponse.json({ ok: false, error: msg }, { status: 500 });
  }
}
```[cite: 26]

---

### 3. Tambahkan Slot CRUD Foto Dokumentasi di `app/admin/syiar/page.tsx`

Tambahkan *state* `galeriFoto` di dalam `AdminSyiarPage`:
```tsx
const [galeriFoto, setGaleriFoto] = useState<string[]>([]);
