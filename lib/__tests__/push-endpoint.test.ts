import { describe, expect, it } from "vitest";
import { isAllowedPushHost } from "@/lib/push-endpoint";

describe("isAllowedPushHost", () => {
  it("menerima layanan push browser resmi", () => {
    expect(isAllowedPushHost("https://fcm.googleapis.com/fcm/send/abc")).toBe(true);
    expect(isAllowedPushHost("https://updates.push.services.mozilla.com/wpush/v2/abc")).toBe(true);
    expect(isAllowedPushHost("https://web.push.apple.com/abc")).toBe(true);
    expect(isAllowedPushHost("https://wns2-sg2p.notify.windows.com/w/?token=abc")).toBe(true);
  });

  it("menolak alamat lain", () => {
    expect(isAllowedPushHost("https://evil.example/fcm.googleapis.com")).toBe(false);
    expect(isAllowedPushHost("https://fcm.googleapis.com.evil.example/x")).toBe(false);
    expect(isAllowedPushHost("http://fcm.googleapis.com/x")).toBe(false);
    expect(isAllowedPushHost("https://169.254.169.254/latest")).toBe(false);
    expect(isAllowedPushHost("https://localhost/x")).toBe(false);
  });
});
