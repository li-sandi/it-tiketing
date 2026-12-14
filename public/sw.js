function getSafePushUrl(rawUrl) {
  if (
    typeof rawUrl === "string" &&
    rawUrl.startsWith("/") &&
    !rawUrl.startsWith("//") &&
    !rawUrl.startsWith("/\\")
  ) {
    return rawUrl;
  }
  return "/dashboard";
}

self.addEventListener("push", (event) => {
  let data = {};
  if (event.data) {
    try {
      data = event.data.json();
    } catch {
      data = { body: event.data.text() };
    }
  }
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    data = {};
  }

  const title =
    typeof data.title === "string" && data.title.trim()
      ? data.title
      : "IT Service Desk | Debito Jogja";
  const body =
    typeof data.body === "string" && data.body.trim()
      ? data.body
      : "Ada pembaruan tiket layanan IT.";
  const targetUrl = getSafePushUrl(data.url);
  const tag =
    typeof data.tag === "string" && data.tag.trim() ? data.tag : "it-ticketing";

  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      icon: "/icon.svg",
      badge: "/icon.svg",
      tag,
      data: { url: targetUrl },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const targetUrl = getSafePushUrl(event.notification?.data?.url);

  event.waitUntil(
    clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then((clientList) => {
        for (const client of clientList) {
          let sameOrigin = false;
          try {
            sameOrigin = new URL(client.url).origin === self.location.origin;
          } catch {
            sameOrigin = false;
          }
          if ("focus" in client && sameOrigin) {
            if (typeof client.navigate === "function") {
              client.navigate(targetUrl);
            }
            return client.focus();
          }
        }
        return clients.openWindow(targetUrl);
      }),
  );
});
