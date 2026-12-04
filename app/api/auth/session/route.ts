import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { ADMIN_COOKIE_NAME, verifySessionToken } from "@/lib/auth";

export async function GET() {
  const cookieStore = await cookies();
  const token = cookieStore.get(ADMIN_COOKIE_NAME)?.value;
  const session = verifySessionToken(token);

  if (!session) {
    return NextResponse.json(
      {
        ok: false,
        authenticated: false,
        email: null,
        user: null,
      },
      { status: 200 }
    );
  }

  return NextResponse.json(
    {
      ok: true,
      authenticated: true,
      email: session.email,
      user: { email: session.email },
    },
    { status: 200 }
  );
}
