import { NextResponse } from "next/server";
import type { User } from "@prisma/client";
import { getCurrentUser } from "./auth";

type AuthOk = { user: User; response?: undefined };
type AuthFail = { user?: undefined; response: NextResponse };

export async function requireApiUser(): Promise<AuthOk | AuthFail> {
  const user = await getCurrentUser();
  if (!user) {
    return {
      response: NextResponse.json({ error: "Please sign in to continue." }, { status: 401 }),
    };
  }
  return { user };
}

export function demoReadOnly() {
  return NextResponse.json(
    { error: "The demo workspace is read-only. Create an account to make changes." },
    { status: 403 }
  );
}

export async function requireApiWriter(): Promise<AuthOk | AuthFail> {
  const result = await requireApiUser();
  if (!result.user) return result;
  if (result.user.role === "demo") {
    return { response: demoReadOnly() };
  }
  return result;
}

export async function requireApiAdmin(): Promise<AuthOk | AuthFail> {
  const result = await requireApiUser();
  if (!result.user) return result;
  if (result.user.role !== "admin") {
    return {
      response: NextResponse.json({ error: "Administrator access required." }, { status: 403 }),
    };
  }
  return result;
}

export function badRequest(message: string) {
  return NextResponse.json({ error: message }, { status: 400 });
}

export function notFound(message = "Not found.") {
  return NextResponse.json({ error: message }, { status: 404 });
}

export function serverError(message = "Something went wrong. Please try again.") {
  return NextResponse.json({ error: message }, { status: 500 });
}
