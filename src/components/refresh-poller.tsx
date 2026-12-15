"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

export function RefreshWhileProcessing({ status }: { status: string }) {
  const router = useRouter();

  useEffect(() => {
    if (status !== "processing") return;
    const timer = setInterval(() => router.refresh(), 2500);
    return () => clearInterval(timer);
  }, [status, router]);

  return null;
}
