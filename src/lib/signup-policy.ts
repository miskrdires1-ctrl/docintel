export type SignupMode = "open" | "allowlist" | "closed";

export function signupMode(): SignupMode {
  const raw = (process.env.SIGNUP_MODE || "open").trim().toLowerCase();
  if (raw === "closed" || raw === "allowlist" || raw === "open") return raw;
  return "open";
}

export function signupMaxUsers(): number | null {
  const value = Number(process.env.SIGNUP_MAX_USERS);
  return Number.isFinite(value) && value > 0 ? Math.floor(value) : null;
}

function allowlistEntries() {
  return (process.env.SIGNUP_ALLOWLIST || "")
    .split(",")
    .map((entry) => entry.trim().toLowerCase())
    .filter(Boolean);
}

export function checkSignupPolicy(email: string, userCount?: number): { allowed: boolean; reason?: string } {
  const mode = signupMode();
  if (mode === "closed") {
    return {
      allowed: false,
      reason: "Sign-up is closed for this workspace. Use the demo or ask an administrator for access.",
    };
  }
  if (mode === "allowlist") {
    const normalized = email.trim().toLowerCase();
    const allowed = allowlistEntries().some((entry) =>
      entry.startsWith("@") ? normalized.endsWith(entry) : normalized === entry
    );
    if (!allowed) {
      return { allowed: false, reason: "This email is not on the invite list for this workspace." };
    }
  }
  const max = signupMaxUsers();
  if (max !== null && userCount !== undefined && userCount >= max) {
    return { allowed: false, reason: "This workspace has reached its account limit." };
  }
  return { allowed: true };
}

export function demoEnabled() {
  return (process.env.DEMO_ENABLED || "true").trim().toLowerCase() !== "false";
}

export function contactEmail() {
  return (process.env.CONTACT_EMAIL || "").trim();
}
