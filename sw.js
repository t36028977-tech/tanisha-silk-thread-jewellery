
self.addEventListener("push", (event) => {
  let data = {};

  try {
    data = event.data ? event.data.json() : {};
  } catch (error) {
    data = {
      title: "Tanisha Silk Thread Jewellery",
      body: event.data ? event.data.text() : "You have a new order!"
    };
  }

  const title = data.title || "Tanisha Jewellery - New Order";

  const options = {
    body: data.body || "A customer has placed a new order!",
    data: {
      url: data.url || "/"
    },
    tag: data.tag || "tanisha-new-order",
    renotify: true
  };

  event.waitUntil(
    self.registration.showNotification(title, options)
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();

  const url = new URL(
    event.notification.data.url || "/",
    self.location.origin
  ).href;

  event.waitUntil(
    clients.matchAll({
      type: "window",
      includeUncontrolled: true
    }).then((windowClients) => {
      for (const client of windowClients) {
        if (client.url.startsWith(self.location.origin)) {
          return client.focus();
        }
      }

      return clients.openWindow(url);
    })
  );
});
