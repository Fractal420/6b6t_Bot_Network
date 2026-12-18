/* Fractal dashboard service worker — shows alerts even when the browser is closed (Web Push). */
self.addEventListener("install", (event) => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

function captchaTagMatches(tag, want) {
  const t = String(tag || "");
  if (!want || want === "fractal-captcha") return t.startsWith("fractal-captcha");
  return t === want;
}

function closeNotifications(match) {
  return self.registration.getNotifications().then((list) => {
    for (const n of list) {
      if (match(n)) n.close();
    }
  });
}

function buildNotification(data) {
  const type = data.type || "detection";
  const isCaptcha = type === "captcha";
  const link = data.link || null;
  const title =
    data.title || (isCaptcha ? "6b6t captcha" : type === "test" ? "Fractal notifications on" : "Fractal420");
  const body =
    data.body ||
    (isCaptcha ? "Solve the captcha, then rejoin." : type === "test" ? "Background push works on this device." : "");
  const tag = data.tag || (isCaptcha ? "fractal-captcha" : type === "test" ? "fractal-push-test" : "fractal-detection");
  const url = data.url || (isCaptcha ? "/#detect" : "/#detect");
  const options = {
    body,
    tag,
    renotify: true,
    requireInteraction: Boolean(data.requireInteraction) || isCaptcha,
    icon: "/logo-icon.png",
    badge: "/logo-icon.png",
    data: { url, link },
    actions: isCaptcha
      ? link
        ? [
            { action: "open", title: "Open captcha" },
            { action: "dashboard", title: "Open dashboard" },
          ]
        : [{ action: "dashboard", title: "Open dashboard" }]
      : [{ action: "dashboard", title: type === "test" ? "Open dashboard" : "Open Detect" }],
  };
  return { title, options };
}

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const data = event.notification.data || {};
  const target = data.url || "/";
  if (event.action === "open" && data.link) {
    event.waitUntil(self.clients.openWindow(data.link));
    return;
  }
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        if ("focus" in client) {
          client.postMessage({ type: "captcha-focus", link: data.link || null });
          return client.focus();
        }
      }
      if (self.clients.openWindow) return self.clients.openWindow(target);
    }),
  );
});

self.addEventListener("message", (event) => {
  const data = event.data || {};
  if (data.type === "captcha-notify") {
    const { title, options } = buildNotification({ ...data, type: "captcha" });
    event.waitUntil(self.registration.showNotification(title, options));
    return;
  }
  if (data.type === "detection-notify") {
    const { title, options } = buildNotification({ ...data, type: "detection" });
    event.waitUntil(self.registration.showNotification(title, options));
    return;
  }
  if (data.type === "clear-captcha") {
    event.waitUntil(closeNotifications((n) => captchaTagMatches(n.tag, data.tag || "")));
  }
});

// Web Push: the server sends this while the site/browser is closed.
self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { title: "Fractal420", body: event.data ? event.data.text() : "" };
  }
  if (!data || typeof data !== "object") data = {};
  event.waitUntil(
    (async () => {
      // Online was turned off (or the alert was cleared): close captcha notifications.
      if (data.type === "clear") {
        const want = data.tag || "";
        await closeNotifications((n) => captchaTagMatches(n.tag, want));
        return;
      }
      // Detection alerts honour "only when background" — a visible tab handles those in-page.
      if (data.type === "detection" && data.onlyHidden !== false) {
        const clients = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
        if (clients.some((client) => client.visibilityState === "visible")) return;
      }
      const { title, options } = buildNotification(data);
      await self.registration.showNotification(title, options);
    })(),
  );
});

// Push subscription rotated by the browser — ask open tabs to re-sync with the server.
self.addEventListener("pushsubscriptionchange", (event) => {
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clients) => {
      for (const client of clients) client.postMessage({ type: "push-resync" });
    }),
  );
});
