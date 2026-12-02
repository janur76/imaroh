import { NextRequest, NextResponse } from "next/server";

export async function POST(req: NextRequest) {
  try {
    const incomingForm = await req.formData();
    const file = incomingForm.get("file");
    const judul = String(incomingForm.get("judul") || "Kegiatan Masjid").trim();

    if (!(file instanceof File)) {
      return NextResponse.json(
        { ok: false, error: "File gambar tidak ditemukan pada permintaan upload." },
        { status: 400 }
      );
    }

    const gasWebhookUrl =
      process.env.GOOGLE_DRIVE_UPLOAD_WEBHOOK_URL ||
      process.env.APPS_SCRIPT_URL ||
      process.env.GOOGLE_APPS_SCRIPT_URL ||
      process.env.GAS_WEB_APP_URL ||
      process.env.NEXT_PUBLIC_APPS_SCRIPT_URL ||
      process.env.NEXT_PUBLIC_GAS_URL ||
      "";

    const apiSecret =
      process.env.API_SECRET ||
      process.env.APPS_SCRIPT_SECRET ||
      process.env.GAS_API_SECRET ||
      process.env.IMAROH_API_SECRET ||
      "";

    if (!gasWebhookUrl) {
      return NextResponse.json(
        {
          ok: false,
          error:
            "URL Web App Google Apps Script belum ditemukan di Environment Variables Vercel.",
        },
        { status: 500 }
      );
    }

    if (!apiSecret) {
      return NextResponse.json(
        {
          ok: false,
          error: "API_SECRET belum ditemukan di Environment Variables Vercel.",
        },
        { status: 500 }
      );
    }

    const bytes = await file.arrayBuffer();
    const base64Data = Buffer.from(bytes).toString("base64");

    const gasRes = await fetch(gasWebhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        secret: apiSecret,
        action: "uploadKegiatanFoto",
        filename: file.name,
        mimeType: file.type || "image/jpeg",
        base64: base64Data,
        judul,
      }),
    });

    const rawText = await gasRes.text();
    let gasJson: any = null;
    try {
      gasJson = JSON.parse(rawText);
    } catch {
      return NextResponse.json(
        {
          ok: false,
          error: `Respons Apps Script bukan JSON valid (HTTP ${gasRes.status}). Pastikan Web App sudah di-deploy versi terbaru.`,
        },
        { status: 502 }
      );
    }

    const fileId = String(gasJson?.fileId || gasJson?.id || "").trim();
    const lh3Url =
      String(gasJson?.lh3Url || "").trim() ||
      (fileId ? `https://lh3.googleusercontent.com/d/${fileId}` : "");

    if (!gasRes.ok || gasJson?.status === "error" || gasJson?.ok === false || !lh3Url) {
      return NextResponse.json(
        {
          ok: false,
          error:
            gasJson?.message ||
            gasJson?.error ||
            "Gagal menyimpan foto ke Google Drive.",
        },
        { status: 502 }
      );
    }

    return NextResponse.json({
      ok: true,
      fileId,
      lh3Url,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Terjadi kesalahan saat upload.";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
