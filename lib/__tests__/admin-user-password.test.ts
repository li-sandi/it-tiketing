import { beforeEach, describe, expect, it, vi } from "vitest";

const getAdminUser = vi.fn();
const updateUserById = vi.fn();
const maybeSingle = vi.fn();
const logAdminAction = vi.fn();

vi.mock("server-only", () => ({}));
vi.mock("@/lib/admin-auth", () => ({ getAdminUser: () => getAdminUser() }));
vi.mock("@/lib/admin-audit", () => ({
  logAdminAction: (params: unknown) => logAdminAction(params),
}));
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle }) }) }),
    auth: { admin: { updateUserById } },
  }),
}));

import { POST } from "@/app/api/admin/users/[id]/password/route";

const TARGET_ID = "aaaaaaaa-0000-4000-8000-000000000003";

function call(body: unknown, id = TARGET_ID) {
  const request = new Request(`http://localhost/api/admin/users/${id}/password`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return POST(request, { params: Promise.resolve({ id }) } as never);
}

describe("POST /api/admin/users/[id]/password", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getAdminUser.mockResolvedValue({ user: { id: "admin-1" } });
    maybeSingle.mockResolvedValue({ data: { id: TARGET_ID, nama: "Uji IT" }, error: null });
    updateUserById.mockResolvedValue({ error: null });
  });

  it("rejects non-admins", async () => {
    getAdminUser.mockResolvedValue(null);
    const response = await call({ password: "rahasia-baru-123" });
    expect(response.status).toBe(403);
    expect(updateUserById).not.toHaveBeenCalled();
  });

  it("rejects short and overlong passwords", async () => {
    expect((await call({ password: "pendek" })).status).toBe(400);
    expect((await call({ password: "x".repeat(73) })).status).toBe(400);
    expect((await call({})).status).toBe(400);
    expect(updateUserById).not.toHaveBeenCalled();
  });

  it("rejects an invalid or unknown user id", async () => {
    expect((await call({ password: "rahasia-baru-123" }, "bukan-uuid")).status).toBe(400);
    maybeSingle.mockResolvedValue({ data: null, error: null });
    expect((await call({ password: "rahasia-baru-123" })).status).toBe(404);
    expect(updateUserById).not.toHaveBeenCalled();
  });

  it("sets the password and logs the action without the password", async () => {
    const response = await call({ password: "rahasia-baru-123" });
    expect(response.status).toBe(200);
    expect(updateUserById).toHaveBeenCalledWith(TARGET_ID, { password: "rahasia-baru-123" });
    expect(logAdminAction).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(logAdminAction.mock.calls[0][0])).not.toContain("rahasia-baru-123");
  });

  it("explains a password rejected by Supabase Auth", async () => {
    updateUserById.mockResolvedValue({ error: { message: "Password should contain at least one character of each" } });
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const response = await call({ password: "rahasia-baru-123" });
    expect(response.status).toBe(400);
    expect(logAdminAction).not.toHaveBeenCalled();
    spy.mockRestore();
  });
});
