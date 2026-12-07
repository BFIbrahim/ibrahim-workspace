"use client";

import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, LoaderCircle, LockKeyhole, Save, Shield, UserRound, UsersRound } from "lucide-react";
import { sendCsrfRequest } from "@/lib/csrf-request";
import type { SessionUser } from "@/lib/auth";

type UserRole = SessionUser["role"];
interface Account extends SessionUser {
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}
interface WorkspaceSettings {
  timeZone: string;
  updatedAt: string;
}

const fieldClass = "mt-1.5 w-full rounded-lg border bg-white px-3 py-2.5 text-sm";
const timeZones = [
  "Asia/Dhaka",
  "Asia/Kolkata",
  "Asia/Dubai",
  "Asia/Singapore",
  "Europe/London",
  "America/New_York",
  "America/Los_Angeles",
  "UTC",
];
const roles: UserRole[] = ["ADMIN", "MANAGER", "MEMBER"];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isProfile(value: unknown): value is SessionUser {
  return isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.name === "string" &&
    typeof value.email === "string" &&
    (value.role === "ADMIN" || value.role === "MANAGER" || value.role === "MEMBER");
}

function isAccount(value: unknown): value is Account {
  return isProfile(value) &&
    isRecord(value) &&
    typeof value.isActive === "boolean" &&
    typeof value.createdAt === "string" &&
    typeof value.updatedAt === "string";
}

function isWorkspaceSettings(value: unknown): value is WorkspaceSettings {
  return isRecord(value) &&
    typeof value.timeZone === "string" &&
    typeof value.updatedAt === "string";
}

function errorForStatus(status: number) {
  if (status === 400) return "Check the entered details. Passwords must be at least 15 characters.";
  if (status === 401) return "Your session expired or the current password is incorrect.";
  if (status === 403) return "You do not have permission to change this setting.";
  if (status === 404) return "This account or setting is no longer available. Reload and try again.";
  if (status === 409) return "That email is already in use, or the last active administrator cannot be changed.";
  if (status === 503) return "The settings service is unavailable. Try again in a moment.";
  return "The change could not be saved. Please try again.";
}

async function getJson(path: string): Promise<unknown> {
  const response = await fetch(`/api/settings/${path}`, { cache: "no-store" });
  if (!response.ok) throw new Error(errorForStatus(response.status));
  return response.json();
}

async function saveJson(path: string, method: "POST" | "PATCH", body: object): Promise<unknown> {
  const response = await sendCsrfRequest(`/api/settings/${path}`, method, body);
  if (!response.ok) throw new Error(errorForStatus(response.status));
  return response.json();
}

function PageHeading({ title, description, icon: Icon }: {
  title: string;
  description: string;
  icon: typeof UserRound;
}) {
  return (
    <div className="mb-5 flex items-start gap-3">
      <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary"><Icon aria-hidden="true" className="size-[18px]" /></span>
      <div><h2 className="text-base font-semibold">{title}</h2><p className="mt-1 text-xs leading-5 text-muted-foreground">{description}</p></div>
    </div>
  );
}

function AccountEditor({
  account,
  currentUserId,
  onSave,
  onResetPassword,
  busy,
}: {
  account: Account;
  currentUserId: string;
  onSave: (account: Account) => Promise<void>;
  onResetPassword: (account: Account, password: string) => Promise<boolean>;
  busy: boolean;
}) {
  const [resetOpen, setResetOpen] = useState(false);
  const [password, setPassword] = useState("");
  const isSelf = account.id === currentUserId;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    const updatedAccount = {
      ...account,
      name: String(values.get("name") ?? "").trim(),
      email: String(values.get("email") ?? "").trim(),
      role: roles.find(role => role === values.get("role")) ?? account.role,
      isActive: isSelf ? account.isActive : values.get("isActive") === "on",
    };
    if (account.isActive && !updatedAccount.isActive &&
        !window.confirm(`Deactivate ${account.name}'s account? Their active sessions will be signed out.`)) return;
    if (account.role === "ADMIN" && updatedAccount.role !== "ADMIN" &&
        !window.confirm(`Remove administrator access from ${account.name}?`)) return;
    await onSave(updatedAccount);
  }

  async function reset(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (await onResetPassword(account, password)) {
      setPassword("");
      setResetOpen(false);
    }
  }

  return (
    <article className="rounded-lg border bg-white p-4">
      <form className="grid gap-3 sm:grid-cols-2" onSubmit={submit}>
        <label className="text-xs font-medium">Name
          <input className={fieldClass} defaultValue={account.name} maxLength={150} name="name" required />
        </label>
        <label className="text-xs font-medium">Email
          <input className={fieldClass} defaultValue={account.email} maxLength={254} name="email" required type="email" />
        </label>
        <label className="text-xs font-medium">Role
          <select className={fieldClass} defaultValue={account.role} disabled={isSelf} name="role">
            {roles.map(role => <option key={role} value={role}>{role}</option>)}
          </select>
        </label>
        <label className="flex items-center gap-2 self-end pb-2 text-xs font-medium">
          <input defaultChecked={account.isActive} disabled={isSelf} name="isActive" type="checkbox" />
          Active account
        </label>
        <div className="flex flex-wrap gap-2 sm:col-span-2">
          <button className="inline-flex items-center gap-2 rounded-lg bg-primary px-3.5 py-2 text-xs font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-60" disabled={busy} type="submit">
            {busy ? <LoaderCircle aria-hidden="true" className="size-3.5 animate-spin" /> : <Save aria-hidden="true" className="size-3.5" />}
            Save account
          </button>
          <button className="rounded-lg border px-3.5 py-2 text-xs font-semibold hover:bg-muted disabled:opacity-50" disabled={isSelf || busy} onClick={() => setResetOpen(!resetOpen)} type="button">
            Reset password
          </button>
          <span className={`self-center text-xs ${account.isActive ? "text-emerald-700" : "text-muted-foreground"}`}>{account.isActive ? "Active" : "Inactive"}</span>
        </div>
      </form>
      {resetOpen && (
        <form className="mt-4 flex flex-wrap items-end gap-3 border-t pt-4" onSubmit={reset}>
          <label className="min-w-52 flex-1 text-xs font-medium">New temporary password
            <input autoComplete="new-password" className={fieldClass} maxLength={128} minLength={15} onChange={event => setPassword(event.currentTarget.value)} required type="password" value={password} />
          </label>
          <button className="rounded-lg border px-3.5 py-2.5 text-xs font-semibold hover:bg-muted disabled:opacity-60" disabled={busy} type="submit">Set password</button>
        </form>
      )}
    </article>
  );
}

export function SettingsManager({ user }: { user: SessionUser }) {
  const router = useRouter();
  const [profile, setProfile] = useState<SessionUser>(user);
  const [workspace, setWorkspace] = useState<WorkspaceSettings | null>(null);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [isAdmin, setIsAdmin] = useState(user.role === "ADMIN");

  useEffect(() => {
    let active = true;
    void Promise.all([getJson("profile"), getJson("workspace")])
      .then(async ([profileData, workspaceData]) => {
        if (!isProfile(profileData) || !isWorkspaceSettings(workspaceData)) {
          throw new Error("Settings could not be verified. Reload and try again.");
        }
        let accountData: unknown = [];
        if (profileData.role === "ADMIN") accountData = await getJson("accounts");
        if (!Array.isArray(accountData) || !accountData.every(isAccount)) {
          throw new Error("Account list could not be verified. Reload and try again.");
        }
        if (!active) return;
        setProfile(profileData);
        setIsAdmin(profileData.role === "ADMIN");
        setWorkspace(workspaceData);
        setAccounts(accountData);
      })
      .catch(caught => {
        if (active) setError(caught instanceof Error ? caught.message : "Settings could not be loaded.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, []);

  async function submitProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    setBusy("profile"); setError(""); setNotice("");
    try {
      const result = await saveJson("profile", "PATCH", {
        name: String(values.get("name") ?? "").trim(),
        email: String(values.get("email") ?? "").trim(),
      });
      if (!isProfile(result)) throw new Error("The updated profile could not be verified.");
      setProfile(result); setNotice("Profile updated."); router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Profile could not be saved.");
    } finally {
      setBusy(""); 
    }
  }

  async function submitPassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    const newPassword = String(values.get("newPassword") ?? "");
    if (newPassword !== String(values.get("confirmPassword") ?? "")) {
      setError("New password and confirmation do not match.");
      return;
    }
    setBusy("password"); setError(""); setNotice("");
    try {
      await saveJson("password", "POST", {
        currentPassword: String(values.get("currentPassword") ?? ""),
        newPassword,
      });
      form.reset(); setNotice("Password updated. Other active sessions were signed out.");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Password could not be updated.");
    } finally {
      setBusy("");
    }
  }

  async function submitWorkspace(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    const timeZone = String(values.get("timeZone") ?? "");
    if (workspace?.timeZone !== timeZone &&
        !window.confirm(`Change the workspace timezone to ${timeZone}? New work dates and report month boundaries will use it.`)) return;
    setBusy("workspace"); setError(""); setNotice("");
    try {
      const result = await saveJson("workspace", "PATCH", { timeZone });
      if (!isWorkspaceSettings(result)) throw new Error("The updated workspace settings could not be verified.");
      setWorkspace(result); setNotice("Workspace timezone updated. New work dates use this timezone.");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Workspace settings could not be saved.");
    } finally {
      setBusy("");
    }
  }

  async function createAccount(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    setBusy("create-account"); setError(""); setNotice("");
    try {
      const result = await saveJson("accounts", "POST", {
        name: String(values.get("name") ?? "").trim(),
        email: String(values.get("email") ?? "").trim(),
        password: String(values.get("password") ?? ""),
        role: String(values.get("role") ?? "MEMBER"),
      });
      if (!isAccount(result)) throw new Error("The new account could not be verified.");
      setAccounts(previous => [...previous, result].sort((a, b) => a.name.localeCompare(b.name)));
      form.reset(); setNotice("Account created.");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Account could not be created.");
    } finally {
      setBusy("");
    }
  }

  async function updateAccount(account: Account) {
    setBusy(account.id); setError(""); setNotice("");
    try {
      const result = await saveJson(`accounts/${account.id}`, "PATCH", {
        name: account.name,
        email: account.email,
        role: account.role,
        isActive: account.isActive,
      });
      if (!isAccount(result)) throw new Error("The updated account could not be verified.");
      setAccounts(previous => previous.map(item => item.id === result.id ? result : item));
      if (result.id === profile.id) {
        setProfile(result);
        setIsAdmin(result.role === "ADMIN");
      }
      setNotice("Account updated.");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Account could not be updated.");
    } finally {
      setBusy("");
    }
  }

  async function resetAccountPassword(account: Account, password: string) {
    setBusy(account.id); setError(""); setNotice("");
    try {
      await saveJson(`accounts/${account.id}/password`, "POST", { password });
      setNotice(`Password reset for ${account.email}. Their other sessions were signed out.`);
      return true;
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Password could not be reset.");
      return false;
    } finally {
      setBusy("");
    }
  }

  if (loading) {
    return <div className="flex items-center gap-2 rounded-xl border bg-white p-6 text-sm text-muted-foreground"><LoaderCircle aria-hidden="true" className="size-4 animate-spin" />Loading settings…</div>;
  }

  return (
    <div className="space-y-6">
      <header>
        <p className="text-sm font-medium text-primary">Preferences and access</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight sm:text-3xl">Settings</h1>
        <p className="mt-2 text-sm text-muted-foreground">Manage your profile, password, and workspace access.</p>
      </header>

      {error && <div className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800" role="alert"><AlertCircle aria-hidden="true" className="mt-0.5 size-4 shrink-0" />{error}</div>}
      {notice && <p className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800" role="status">{notice}</p>}

      <section className="rounded-xl border bg-card p-5 shadow-sm sm:p-6">
        <PageHeading description="Update the name and email shown on your account. Email is also used to sign in." icon={UserRound} title="My profile" />
        <form className="grid gap-4 sm:grid-cols-2" onSubmit={submitProfile}>
          <label className="text-xs font-medium">Full name
            <input className={fieldClass} defaultValue={profile.name} key={`name-${profile.name}`} maxLength={150} name="name" required />
          </label>
          <label className="text-xs font-medium">Email
            <input className={fieldClass} defaultValue={profile.email} key={`email-${profile.email}`} maxLength={254} name="email" required type="email" />
          </label>
          <div className="flex items-center justify-between gap-3 sm:col-span-2">
            <span className="text-xs text-muted-foreground">Role: {profile.role}</span>
            <button className="inline-flex items-center gap-2 rounded-lg bg-primary px-3.5 py-2 text-xs font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-60" disabled={busy === "profile"} type="submit">
              {busy === "profile" ? <LoaderCircle aria-hidden="true" className="size-3.5 animate-spin" /> : <Save aria-hidden="true" className="size-3.5" />}Save profile
            </button>
          </div>
        </form>
      </section>

      <section className="rounded-xl border bg-card p-5 shadow-sm sm:p-6">
        <PageHeading description="Confirm your current password. Other signed-in sessions will be revoked after a successful change." icon={LockKeyhole} title="Change password" />
        <form className="grid gap-4 sm:grid-cols-3" onSubmit={submitPassword}>
          <label className="text-xs font-medium">Current password
            <input autoComplete="current-password" className={fieldClass} maxLength={128} name="currentPassword" required type="password" />
          </label>
          <label className="text-xs font-medium">New password (15–128 characters)
            <input autoComplete="new-password" className={fieldClass} maxLength={128} minLength={15} name="newPassword" required type="password" />
          </label>
          <label className="text-xs font-medium">Confirm new password
            <input autoComplete="new-password" className={fieldClass} maxLength={128} minLength={15} name="confirmPassword" required type="password" />
          </label>
          <div className="sm:col-span-3">
            <button className="inline-flex items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-semibold hover:bg-muted disabled:opacity-60" disabled={busy === "password"} type="submit">
              {busy === "password" ? <LoaderCircle aria-hidden="true" className="size-3.5 animate-spin" /> : <LockKeyhole aria-hidden="true" className="size-3.5" />}Update password
            </button>
          </div>
        </form>
      </section>

      <section className="rounded-xl border bg-card p-5 shadow-sm sm:p-6">
        <PageHeading description="This timezone determines the workspace work date and report month boundaries. Existing records keep their saved dates." icon={Shield} title="Workspace timezone" />
        <form className="flex flex-wrap items-end gap-4" onSubmit={submitWorkspace}>
          <label className="min-w-60 flex-1 text-xs font-medium">Timezone
            <select className={fieldClass} defaultValue={workspace?.timeZone} disabled={!isAdmin} name="timeZone">
              {!timeZones.includes(workspace?.timeZone ?? "") && workspace?.timeZone && <option value={workspace.timeZone}>{workspace.timeZone}</option>}
              {timeZones.map(zone => <option key={zone} value={zone}>{zone}</option>)}
            </select>
          </label>
          {isAdmin ? (
            <button className="inline-flex items-center gap-2 rounded-lg border px-3.5 py-2.5 text-xs font-semibold hover:bg-muted disabled:opacity-60" disabled={busy === "workspace"} type="submit">
              {busy === "workspace" ? <LoaderCircle aria-hidden="true" className="size-3.5 animate-spin" /> : <Save aria-hidden="true" className="size-3.5" />}Save timezone
            </button>
          ) : <p className="pb-2 text-xs text-muted-foreground">Only an administrator can change the workspace timezone.</p>}
        </form>
      </section>

      {isAdmin && (
        <section className="rounded-xl border bg-card p-5 shadow-sm sm:p-6">
          <PageHeading description="Create sign-in accounts and update their roles or access. Password changes sign out the account's other sessions." icon={UsersRound} title="Account management" />
          <form className="mb-5 grid gap-3 rounded-lg border bg-muted/30 p-4 sm:grid-cols-2 lg:grid-cols-4" onSubmit={createAccount}>
            <label className="text-xs font-medium">Name
              <input className={fieldClass} maxLength={150} name="name" required />
            </label>
            <label className="text-xs font-medium">Email
              <input className={fieldClass} maxLength={254} name="email" required type="email" />
            </label>
            <label className="text-xs font-medium">Initial password (15+ characters)
              <input autoComplete="new-password" className={fieldClass} maxLength={128} minLength={15} name="password" required type="password" />
            </label>
            <label className="text-xs font-medium">Role
              <select className={fieldClass} defaultValue="MEMBER" name="role">
                {roles.map(role => <option key={role} value={role}>{role}</option>)}
              </select>
            </label>
            <div className="sm:col-span-2 lg:col-span-4">
              <button className="inline-flex items-center gap-2 rounded-lg bg-primary px-3.5 py-2 text-xs font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-60" disabled={busy === "create-account"} type="submit">
                {busy === "create-account" ? <LoaderCircle aria-hidden="true" className="size-3.5 animate-spin" /> : <UsersRound aria-hidden="true" className="size-3.5" />}Create account
              </button>
            </div>
          </form>
          <div className="space-y-3">
            {accounts.map(account => (
              <AccountEditor
                account={account}
                busy={busy === account.id}
                currentUserId={profile.id}
                key={`${account.id}-${account.updatedAt}`}
                onResetPassword={resetAccountPassword}
                onSave={updateAccount}
              />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
