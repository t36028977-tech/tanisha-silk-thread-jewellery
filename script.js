
import {
  supabase,
  customerSupabase,
  supabaseConfigured
} from "./supabase.js";

// IMPORTANT: Replace these values during Supabase setup.
const SELLER_USER_ID = "ce33cf54-de8e-4c22-8103-11e46d990e70";
const IMAGE_BUCKET = "product-images";
const SHOP_WHATSAPP = "919080881602";
const VAPID_PUBLIC_KEY = "BCz5-WWefWvj0uEF6gvY_rL8pBK4jGo1RcclIi2JuGzbwCv-iDbeE3rDJMWRuUwQDNP4z_Gwb_6a13pbPiHXuF8";

let products = [];
let cart = [];
let viewerImages = [];
let viewerIndex = 0;

// Currently signed-in customer
let customerUser = null;

const $ = (selector) => document.querySelector(selector);

function urlBase64ToUint8Array(base64String) {
  const padding = "=".repeat((4 - base64String.length % 4) % 4);
  const base64 = (base64String + padding)
    .replace(/-/g, "+")
    .replace(/_/g, "/");

  const rawData = window.atob(base64);
  return Uint8Array.from(rawData, (char) => char.charCodeAt(0));
}

async function enableSellerPushNotifications() {
  const { data: { user } } = await supabase.auth.getUser();

  if (!user || user.id !== SELLER_USER_ID) {
    throw new Error("Only the authorised seller can enable notifications.");
  }

  if (!("serviceWorker" in navigator) || !("PushManager" in window)) {
    throw new Error("Push notifications are not supported in this browser.");
  }

  const permission = await Notification.requestPermission();

  if (permission !== "granted") {
    throw new Error("Notification permission was not granted.");
  }

  const registration = await navigator.serviceWorker.ready;

  let subscription = await registration.pushManager.getSubscription();

  if (!subscription) {
    subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY)
    });
  }

  const { error } = await supabase
    .from("push_subscriptions")
    .upsert({
      user_id: user.id,
      endpoint: subscription.endpoint,
      subscription: subscription.toJSON()
    }, {
      onConflict: "endpoint"
    });

  if (error) {
    throw error;
  }

  return "Seller notifications enabled successfully!";
}

const money = (amount) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2
  }).format(Number(amount) || 0);

const escapeHTML = (value = "") =>
  String(value).replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  })[char]);

const imageURL = (path) => {
  if (!path) return "";
  return supabase.storage.from(IMAGE_BUCKET).getPublicUrl(path).data.publicUrl;
};

function message(element, text, isError = false) {
  if (!element) return;
  element.textContent = text;
  element.style.color = isError ? "#b3261e" : "#8d5267";
}

function openModal(id) {
  const element = document.getElementById(id);
  if (element) element.hidden = false;
}

function closeModal(id) {
  const element = document.getElementById(id);
  if (element) element.hidden = true;
}

function updateWhatsAppLink() {
  const link = $("#whatsappLink");
  if (link) {
    link.href = `https://wa.me/${SHOP_WHATSAPP}`;
  }
}

// ==========================================
// BASIC PAGE SETUP
// ==========================================

function setupBasicPage() {
  const year = $("#year");
  if (year) year.textContent = new Date().getFullYear();

  updateWhatsAppLink();

  // EXISTING SELLER BUTTONS
  $("#sellerOpen")?.addEventListener("click", openSeller);
  $("#footerSeller")?.addEventListener("click", openSeller);

  // CUSTOMER ACCOUNT BUTTONS
  $("#customerSignInOpen")?.addEventListener("click", openCustomerAccount);
  $("#customerSignUpOpen")?.addEventListener("click", openCustomerSignUp);

  $("#showCustomerSignUp")?.addEventListener("click", showCustomerSignUp);
  $("#showCustomerSignIn")?.addEventListener("click", showCustomerSignIn);

  $("#customerSignInForm")?.addEventListener("submit", customerSignIn);
  $("#customerSignUpForm")?.addEventListener("submit", customerSignUp);
  $("#customerLogout")?.addEventListener("click", customerLogout);

  // EXISTING SHOPPING CART
  $("#cartOpen")?.addEventListener("click", () => {
    renderCart();
    openModal("cartOverlay");
  });

  $("#checkoutOpen")?.addEventListener("click", () => {
    if (!cart.length) {
      alert("Your shopping bag is empty.");
      return;
    }

    $("#checkoutTotal").textContent = money(cartTotal());
    openModal("checkoutModal");
  });

  // MOBILE MENU
  $("#menuToggle")?.addEventListener("click", () => {
    $(".main-nav")?.classList.toggle("open");
  });

  document.querySelectorAll(".main-nav a").forEach((link) => {
    link.addEventListener("click", () => $(".main-nav")?.classList.remove("open"));
  });

  // CLOSE BUTTONS
  document.querySelectorAll("[data-close]").forEach((button) => {
    button.addEventListener("click", () => closeModal(button.dataset.close));
  });

  // CLOSE MODALS BY CLICKING OUTSIDE
  [
    "cartOverlay",
    "checkoutModal",
    "sellerModal",
    "customerModal"
  ].forEach((id) => {
    document.getElementById(id)?.addEventListener("click", (event) => {
      if (event.target.id === id) {
        closeModal(id);
      }
    });
  });

  // PRODUCT SEARCH AND FILTERS
  $("#searchInput")?.addEventListener("input", renderProducts);
  $("#categoryFilter")?.addEventListener("change", renderProducts);
  $("#sortFilter")?.addEventListener("change", renderProducts);

  // EXISTING FORMS
  $("#checkoutForm")?.addEventListener("submit", placeOrder);
  $("#sellerLoginForm")?.addEventListener("submit", sellerLogin);
  $("#forgotPassword")?.addEventListener("click", resetPassword);
  $("#sellerLogout")?.addEventListener("click", sellerLogout);

  // SELLER PUSH NOTIFICATIONS
  $("#enableNotifications")?.addEventListener("click", async () => {
    const button = $("#enableNotifications");
    const status = $("#notificationMessage");

    button.disabled = true;
    status.textContent = "Enabling notifications...";

    try {
      const result = await enableSellerPushNotifications();
      status.textContent = result;
    } catch (error) {
      console.error(error);
      status.textContent = error.message || "Unable to enable notifications.";
    } finally {
      button.disabled = false;
    }
  });

  // SELLER PRODUCT MANAGEMENT
  $("#productForm")?.addEventListener("submit", saveProduct);
  $("#cancelEdit")?.addEventListener("click", clearProductForm);

  document.querySelectorAll("[data-tab]").forEach((button) => {
    button.addEventListener("click", () => switchTab(button.dataset.tab));
  });

  // PRODUCT IMAGE VIEWER
  $("#viewerClose")?.addEventListener("click", closeViewer);
  $("#viewerPrev")?.addEventListener("click", () => moveViewer(-1));
  $("#viewerNext")?.addEventListener("click", () => moveViewer(1));

  $("#imageViewer")?.addEventListener("click", (event) => {
    if (event.target.id === "imageViewer") closeViewer();
  });

  // PRODUCT GRID
  $("#productGrid")?.addEventListener("click", (event) => {
    const addButton = event.target.closest("[data-add]");

    if (addButton) {
      addToCart(addButton.dataset.add);
      return;
    }

    const photo = event.target.closest("[data-view]");

    if (photo) {
      const product = products.find((item) => item.id === photo.dataset.view);
      if (product) openViewer(product);
    }
  });

  // CART QUANTITY CONTROLS
  $("#cartItems")?.addEventListener("click", (event) => {
    const button = event.target.closest("[data-cart-action]");
    if (!button) return;

    const id = button.dataset.id;
    const action = button.dataset.cartAction;

    if (action === "remove") {
      cart = cart.filter((item) => item.id !== id);
    } else {
      const item = cart.find((entry) => entry.id === id);

      if (item) {
        item.quantity += action === "increase" ? 1 : -1;

        if (item.quantity <= 0) {
          cart = cart.filter((entry) => entry.id !== id);
        }
      }
    }

    renderCart();
  });

  // SELLER PRODUCT ACTIONS
  $("#sellerProducts")?.addEventListener("click", (event) => {
    const button = event.target.closest("[data-product-action]");
    if (!button) return;

    const id = button.dataset.id;
    const action = button.dataset.productAction;

    if (action === "edit") editProduct(id);
    if (action === "delete") deleteProduct(id);
  });

  // SELLER ORDER STATUS
  $("#sellerOrders")?.addEventListener("change", updateOrderStatus);
}

// ==========================================
// LOAD AND DISPLAY PRODUCTS
// ==========================================

async function loadProducts() {
  const grid = $("#productGrid");

  if (!supabaseConfigured) {
    if (grid) {
      grid.innerHTML = `
        <div class="empty-state">
          <p>Website setup is not complete yet.</p>
          <p>Please connect your Supabase project to display products.</p>
        </div>`;
    }
    return;
  }

  const { data, error } = await supabase
    .from("products")
    .select("*")
    .eq("active", true)
    .order("created_at", { ascending: false });

  if (error) {
    if (grid) {
      grid.innerHTML = `<div class="empty-state">Unable to load products. Please try again later.</div>`;
    }

    console.error("Product loading error:", error);
    return;
  }

  products = data || [];
  renderCategories();
  renderProducts();
}

function renderCategories() {
  const select = $("#categoryFilter");
  if (!select) return;

  const previous = select.value;

  const categories = [...new Set(products.map((p) => p.category).filter(Boolean))]
    .sort((a, b) => a.localeCompare(b));

  select.innerHTML =
    '<option value="">All categories</option>' +
    categories.map((category) =>
      `<option value="${escapeHTML(category)}">${escapeHTML(category)}</option>`
    ).join("");

  if (categories.includes(previous)) select.value = previous;
}

function renderProducts() {
  const grid = $("#productGrid");
  if (!grid) return;

  const search = ($("#searchInput")?.value || "").trim().toLowerCase();
  const category = $("#categoryFilter")?.value || "";
  const sort = $("#sortFilter")?.value || "newest";

  let filtered = products.filter((product) => {
    const matchesSearch =
      `${product.name} ${product.description || ""} ${product.category || ""}`
        .toLowerCase().includes(search);

    return matchesSearch && (!category || product.category === category);
  });

  if (sort === "low") filtered.sort((a, b) => Number(a.price) - Number(b.price));
  if (sort === "high") filtered.sort((a, b) => Number(b.price) - Number(a.price));

  if (sort === "newest") {
    filtered.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  }

  if (!filtered.length) {
    grid.innerHTML = `<div class="empty-state">No jewellery found. Please try another search.</div>`;
    return;
  }

  grid.innerHTML = filtered.map((product) => {
    const paths = Array.isArray(product.image_paths) ? product.image_paths : [];
    const firstImage = paths.length ? imageURL(paths[0]) : "";

    return `
      <article class="product-card">
        <div class="product-photo" data-view="${escapeHTML(product.id)}">
          ${
            firstImage
              ? `<img src="${escapeHTML(firstImage)}" alt="${escapeHTML(product.name)}" loading="lazy">`
              : `<div class="photo-placeholder">T</div>`
          }
        </div>

        <div class="product-info">
          <span class="product-category">${escapeHTML(product.category || "Jewellery")}</span>
          <h3>${escapeHTML(product.name)}</h3>
          <p class="product-description">${escapeHTML(product.description || "")}</p>

          <div class="product-bottom">
            <span class="price">${money(product.price)}</span>
            <button class="add-button" data-add="${escapeHTML(product.id)}" type="button">
              Add to bag +
            </button>
          </div>
        </div>
      </article>`;
  }).join("");
}

// ==========================================
// SHOPPING CART
// ==========================================

function addToCart(id) {
  const product = products.find((item) => item.id === id);
  if (!product) return;

  const existing = cart.find((item) => item.id === id);

  if (existing) {
    existing.quantity += 1;
  } else {
    cart.push({ id, quantity: 1 });
  }

  renderCart();

  const count = $("#cartCount");

  if (count) {
    count.textContent = cart.reduce((sum, item) => sum + item.quantity, 0);
  }

  const shopMessage = $("#shopMessage");

  if (shopMessage) {
    shopMessage.textContent = `${product.name} added to your shopping bag.`;
  }
}

function cartTotal() {
  return cart.reduce((total, item) => {
    const product = products.find((entry) => entry.id === item.id);
    return total + (product ? Number(product.price) * item.quantity : 0);
  }, 0);
}

function renderCart() {
  const container = $("#cartItems");
  if (!container) return;

  cart = cart.filter((item) => products.some((p) => p.id === item.id));

  if (!cart.length) {
    container.innerHTML = `<div class="empty-state">Your shopping bag is empty.</div>`;
  } else {
    container.innerHTML = cart.map((item) => {
      const product = products.find((p) => p.id === item.id);
      const path = product?.image_paths?.[0];
      const photo = path ? imageURL(path) : "";

      return `
        <div class="cart-row">
          ${
            photo
              ? `<img class="cart-thumb" src="${escapeHTML(photo)}" alt="">`
              : `<div class="cart-thumb photo-placeholder">T</div>`
          }

          <div>
            <h4>${escapeHTML(product.name)}</h4>
            <small>${money(product.price)}</small>

            <div class="quantity-controls">
              <button type="button" data-cart-action="decrease" data-id="${escapeHTML(item.id)}">−</button>
              <span>${item.quantity}</span>
              <button type="button" data-cart-action="increase" data-id="${escapeHTML(item.id)}">+</button>
            </div>
          </div>

          <button class="remove-item" type="button" data-cart-action="remove" data-id="${escapeHTML(item.id)}" aria-label="Remove item">×</button>
        </div>`;
    }).join("");
  }

  const total = money(cartTotal());

  if ($("#cartTotal")) $("#cartTotal").textContent = total;
  if ($("#checkoutTotal")) $("#checkoutTotal").textContent = total;

  if ($("#cartCount")) {
    $("#cartCount").textContent = cart.reduce((sum, item) => sum + item.quantity, 0);
  }
}

// ==========================================
// GUEST CHECKOUT AND ORDER PLACEMENT
// ==========================================

async function placeOrder(event) {
  event.preventDefault();

  if (!supabaseConfigured) {
    message($("#checkoutMessage"), "The shop database has not been connected yet.", true);
    return;
  }

  if (!cart.length) {
    message($("#checkoutMessage"), "Your shopping bag is empty.", true);
    return;
  }

  const form = event.currentTarget;
  const submitButton = form.querySelector('button[type="submit"]');
  const formData = new FormData(form);

  const customerName = String(formData.get("name") || "").trim();
  const phone = String(formData.get("phone") || "").trim();
  const address = String(formData.get("address") || "").trim();

  if (!customerName || !phone || !address) {
    message($("#checkoutMessage"), "Please complete all delivery details.", true);
    return;
  }

  submitButton.disabled = true;
  submitButton.textContent = "Placing order...";

  const items = cart.map((item) => ({
    product_id: item.id,
    quantity: item.quantity
  }));

  const { data, error } = await supabase.rpc("place_order", {
    p_customer_name: customerName,
    p_phone: phone,
    p_address: address,
    p_items: items
  });

  submitButton.disabled = false;
  submitButton.textContent = "Place order";

  if (error) {
    console.error("Order error:", error);

    message(
      $("#checkoutMessage"),
      "We could not place your order. Please try again or contact the shop.",
      true
    );

    return;
  }

  cart = [];
  renderCart();
  form.reset();

  const orderId = typeof data === "string"
    ? data
    : data?.id || data?.order_id || "";

  message(
    $("#checkoutMessage"),
    `Your order request has been submitted successfully!${orderId ? ` Order reference: ${orderId}` : ""}`
  );

  setTimeout(() => {
    closeModal("checkoutModal");
    closeModal("cartOverlay");
  }, 3500);
}

// ==========================================
// SELLER LOGIN
// ==========================================

async function openSeller() {
  openModal("sellerModal");

  if (!supabaseConfigured) {
    message($("#loginMessage"), "Please complete the Supabase connection first.", true);
    return;
  }

  const { data: { user } } = await supabase.auth.getUser();

  if (user && user.id === SELLER_USER_ID) {
    showSellerDashboard();
  } else {
    $("#sellerLoginPanel").hidden = false;
    $("#sellerDashboard").hidden = true;
  }
}

async function sellerLogin(event) {
  event.preventDefault();

  if (!supabaseConfigured || SELLER_USER_ID.startsWith("YOUR_")) {
    message($("#loginMessage"), "Seller account setup is not complete yet.", true);
    return;
  }

  const form = new FormData(event.currentTarget);
  const email = String(form.get("email") || "").trim();
  const password = String(form.get("password") || "");

  const button = event.currentTarget.querySelector('button[type="submit"]');

  button.disabled = true;
  message($("#loginMessage"), "Signing in...");

  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password
  });

  button.disabled = false;

  if (error) {
    message($("#loginMessage"), "Login failed. Please check your email and password.", true);
    return;
  }

  if (data.user.id !== SELLER_USER_ID) {
    await supabase.auth.signOut();

    message(
      $("#loginMessage"),
      "This account is not authorised to manage this shop.",
      true
    );

    return;
  }

  event.currentTarget.reset();
  showSellerDashboard();
}

async function resetPassword() {
  const email = $("#sellerLoginForm")?.elements.email?.value.trim();

  if (!email) {
    message($("#loginMessage"), "Enter your seller email address first.", true);
    return;
  }

  const { error } = await supabase.auth.resetPasswordForEmail(email);

  if (error) {
    message($("#loginMessage"), "Unable to send the password reset email.", true);
  } else {
    message($("#loginMessage"), "If password recovery is enabled, a reset email will be sent.");
  }
}

async function sellerLogout() {
  await supabase.auth.signOut();

  $("#sellerLoginPanel").hidden = false;
  $("#sellerDashboard").hidden = true;

  message($("#loginMessage"), "You have signed out.");
}

async function showSellerDashboard() {
  $("#sellerLoginPanel").hidden = true;
  $("#sellerDashboard").hidden = false;

  switchTab("productsTab");

  await Promise.all([
    loadSellerProducts(),
    loadSellerOrders()
  ]);
}

function switchTab(tabId) {
  document.querySelectorAll(".tab-panel").forEach((panel) => {
    panel.hidden = panel.id !== tabId;
  });

  document.querySelectorAll("[data-tab]").forEach((button) => {
    button.classList.toggle("active", button.dataset.tab === tabId);
  });
}

async function verifySeller() {
  if (!supabaseConfigured || SELLER_USER_ID.startsWith("YOUR_")) {
    throw new Error("Seller configuration is incomplete.");
  }

  const { data: { user }, error } = await supabase.auth.getUser();

  if (error || !user || user.id !== SELLER_USER_ID) {
    throw new Error("You are not authorised to perform this action.");
  }

  return user;
}

// ==========================================
// SELLER PRODUCT MANAGEMENT
// ==========================================

async function loadSellerProducts() {
  try {
    await verifySeller();

    const { data, error } = await supabase
      .from("products")
      .select("*")
      .order("created_at", { ascending: false });

    if (error) throw error;

    window.__sellerProducts = data || [];
    renderSellerProducts();
  } catch (error) {
    console.error(error);
    $("#sellerProducts").textContent = "Unable to load seller products.";
  }
}

function renderSellerProducts() {
  const container = $("#sellerProducts");
  if (!container) return;

  const list = window.__sellerProducts || [];

  if (!list.length) {
    container.innerHTML = `<div class="empty-state">No products added yet.</div>`;
    return;
  }

  container.innerHTML = list.map((product) => {
    const path = product.image_paths?.[0];
    const photo = path ? imageURL(path) : "";

    return `
      <div class="seller-item">
        ${
          photo
            ? `<img src="${escapeHTML(photo)}" alt="">`
            : `<div class="seller-item-photo photo-placeholder">T</div>`
        }

        <div class="seller-item-info">
          <strong>${escapeHTML(product.name)}</strong>
          <small>${money(product.price)} · ${escapeHTML(product.category || "")} · ${product.active ? "Active" : "Hidden"}</small>
        </div>

        <div class="seller-item-actions">
          <button type="button" data-product-action="edit" data-id="${escapeHTML(product.id)}">Edit</button>
          <button type="button" data-product-action="delete" data-id="${escapeHTML(product.id)}">Delete</button>
        </div>
      </div>`;
  }).join("");
}

function editProduct(id) {
  const product = (window.__sellerProducts || []).find((item) => item.id === id);
  if (!product) return;

  const form = $("#productForm");

  form.elements.id.value = product.id;
  form.elements.name.value = product.name;
  form.elements.description.value = product.description || "";
  form.elements.price.value = product.price;
  form.elements.category.value = product.category || "";
  form.elements.images.value = "";

  $("#productFormTitle").textContent = "Edit product";

  message($("#productMessage"), "Editing " + product.name);

  $("#productsTab").scrollIntoView({
    behavior: "smooth",
    block: "start"
  });
}

function clearProductForm() {
  $("#productForm")?.reset();
  $("#productForm").elements.id.value = "";
  $("#productFormTitle").textContent = "Add a product";
  message($("#productMessage"), "");
}

async function saveProduct(event) {
  event.preventDefault();

  const form = event.currentTarget;
  const button = form.querySelector('button[type="submit"]');

  try {
    const user = await verifySeller();
    const formData = new FormData(form);

    const id = String(formData.get("id") || "");
    const name = String(formData.get("name") || "").trim();
    const description = String(formData.get("description") || "").trim();
    const category = String(formData.get("category") || "").trim();
    const price = Number(formData.get("price"));
    const files = Array.from(form.elements.images.files || []);

    if (!name || !category || !Number.isFinite(price) || price < 0) {
      throw new Error("Enter a valid product name, category and price.");
    }

    if (files.length > 5) {
      throw new Error("You can upload up to 5 images.");
    }

    if (files.some((file) => file.size > 5 * 1024 * 1024)) {
      throw new Error("Each image must be 5 MB or smaller.");
    }

    if (files.some((file) => !file.type.startsWith("image/"))) {
      throw new Error("Please select image files only.");
    }

    button.disabled = true;
    button.textContent = "Saving...";

    message($("#productMessage"), "Saving product...");

    const existing = (window.__sellerProducts || []).find((item) => item.id === id);
    let imagePaths = existing?.image_paths || [];

    if (files.length) {
      const uploaded = [];

      for (const file of files) {
        const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
        const path = `${user.id}/${crypto.randomUUID()}-${safeName}`;

        const { error: uploadError } = await supabase.storage
          .from(IMAGE_BUCKET)
          .upload(path, file, { upsert: false });

        if (uploadError) throw uploadError;

        uploaded.push(path);
      }

      imagePaths = [...imagePaths, ...uploaded];

      if (imagePaths.length > 5) {
        throw new Error("A product can have no more than 5 images in total.");
      }
    }

    const productData = {
      name,
      description,
      price,
      category,
      image_paths: imagePaths,
      active: true
    };

    let result;

    if (id) {
      result = await supabase
        .from("products")
        .update(productData)
        .eq("id", id);
    } else {
      result = await supabase
        .from("products")
        .insert(productData);
    }

    if (result.error) throw result.error;

    clearProductForm();

    message($("#productMessage"), "Product saved successfully!");

    await Promise.all([
      loadSellerProducts(),
      loadProducts()
    ]);
  } catch (error) {
    console.error(error);

    message(
      $("#productMessage"),
      error.message || "Unable to save product.",
      true
    );
  } finally {
    button.disabled = false;
    button.textContent = "Save product";
  }
}

async function deleteProduct(id) {
  if (!confirm("Are you sure you want to delete this product?")) return;

  try {
    await verifySeller();

    const product = (window.__sellerProducts || []).find((item) => item.id === id);
    if (!product) return;

    const { error } = await supabase
      .from("products")
      .delete()
      .eq("id", id);

    if (error) throw error;

    const paths = product.image_paths || [];

    if (paths.length) {
      await supabase.storage.from(IMAGE_BUCKET).remove(paths);
    }

    await Promise.all([
      loadSellerProducts(),
      loadProducts()
    ]);

    message($("#productMessage"), "Product deleted successfully.");
  } catch (error) {
    console.error(error);

    message(
      $("#productMessage"),
      error.message || "Unable to delete product.",
      true
    );
  }
}

// ==========================================
// SELLER CUSTOMER ORDERS
// ==========================================

async function loadSellerOrders() {
  try {
    await verifySeller();

    const { data, error } = await supabase
      .from("orders")
      .select("*, order_items(*)")
      .order("created_at", { ascending: false });

    if (error) throw error;

    renderSellerOrders(data || []);
  } catch (error) {
    console.error(error);
    $("#sellerOrders").textContent = "Unable to load orders.";
  }
}

function renderSellerOrders(orders) {
  const container = $("#sellerOrders");
  if (!container) return;

  if (!orders.length) {
    container.innerHTML = `<div class="empty-state">No customer orders yet.</div>`;
    return;
  }

  const statuses = [
    "Pending",
    "Confirmed",
    "Processing",
    "Shipped",
    "Delivered",
    "Cancelled"
  ];

  container.innerHTML = orders.map((order) => {
    const items = (order.order_items || []).map((item) =>
      `${escapeHTML(item.product_name)} × ${Number(item.quantity)}`
    ).join(", ");

    const phone = String(order.phone || "").replace(/\D/g, "");

    const whatsapp = phone
      ? `<a class="plain-link" href="https://wa.me/${escapeHTML(phone)}" target="_blank" rel="noopener">WhatsApp customer</a>`
      : "";

    return `
      <article class="order-card">
        <div class="order-top">
          <h4>${escapeHTML(order.customer_name)}</h4>
          <strong>${money(order.total)}</strong>
        </div>

        <p>
          <strong>Phone:</strong> ${escapeHTML(order.phone)}<br>
          <strong>Address:</strong> ${escapeHTML(order.address)}<br>
          <strong>Items:</strong> ${items || "No item details"}
        </p>

        ${whatsapp}

        <p><strong>Order status:</strong></p>

        <select data-order-id="${escapeHTML(order.id)}" aria-label="Update order status">
          ${statuses.map((status) =>
            `<option value="${status}" ${order.status === status ? "selected" : ""}>${status}</option>`
          ).join("")}
        </select>
      </article>`;
  }).join("");
}

async function updateOrderStatus(event) {
  const select = event.target.closest("[data-order-id]");
  if (!select) return;

  try {
    await verifySeller();

    const { error } = await supabase
      .from("orders")
      .update({ status: select.value })
      .eq("id", select.dataset.orderId);

    if (error) throw error;

    message($("#productMessage"), "Order status updated.");
  } catch (error) {
    console.error(error);

    alert("Unable to update order status. Please try again.");

    await loadSellerOrders();
  }
}

// ==========================================
// PRODUCT IMAGE VIEWER
// ==========================================

function openViewer(product) {
  viewerImages = (product.image_paths || []).map(imageURL);
  viewerIndex = 0;

  if (!viewerImages.length) return;

  updateViewer();
  openModal("imageViewer");
}

function updateViewer() {
  const image = $("#viewerImage");
  if (!image || !viewerImages.length) return;

  image.src = viewerImages[viewerIndex];

  $("#viewerCounter").textContent =
    `${viewerIndex + 1} / ${viewerImages.length}`;
}

function moveViewer(direction) {
  if (!viewerImages.length) return;

  viewerIndex =
    (viewerIndex + direction + viewerImages.length) % viewerImages.length;

  updateViewer();
}

function closeViewer() {
  closeModal("imageViewer");

  if ($("#viewerImage")) {
    $("#viewerImage").src = "";
  }

  viewerImages = [];
}

// ==========================================
// CUSTOMER AUTHENTICATION
// ==========================================

// Update the customer account interface.
function updateCustomerInterface(user) {
  customerUser = user || null;

  const signInButton = $("#customerSignInOpen");
  const signUpButton = $("#customerSignUpOpen");
  const authPanel = $("#customerAuthPanel");
  const accountPanel = $("#customerAccountPanel");

  if (customerUser) {
    // Customer is signed in.
    if (signInButton) {
      signInButton.textContent = "My Account";
    }

    if (signUpButton) {
      signUpButton.hidden = true;
    }

    if (authPanel) authPanel.hidden = true;
    if (accountPanel) accountPanel.hidden = false;

    if ($("#customerAccountEmail")) {
      $("#customerAccountEmail").textContent = customerUser.email || "";
    }
  } else {
    // Customer is signed out.
    if (signInButton) {
      signInButton.textContent = "Sign In";
    }

    if (signUpButton) {
      signUpButton.hidden = false;
    }

    if (authPanel) authPanel.hidden = false;
    if (accountPanel) accountPanel.hidden = true;
  }
}

// Open customer sign-in or account screen.
function openCustomerAccount() {
  openModal("customerModal");

  if (customerUser) {
    $("#customerAuthPanel").hidden = true;
    $("#customerAccountPanel").hidden = false;

    if ($("#customerAccountEmail")) {
      $("#customerAccountEmail").textContent = customerUser.email || "";
    }
  } else {
    showCustomerSignIn();
  }
}

// Open customer registration.
function openCustomerSignUp() {
  openModal("customerModal");

  if (customerUser) {
    openCustomerAccount();
    return;
  }

  showCustomerSignUp();
}

// Display the registration form.
function showCustomerSignUp() {
  $("#customerAuthPanel").hidden = false;
  $("#customerAccountPanel").hidden = true;

  $("#customerSignInPanel").hidden = true;
  $("#customerSignUpPanel").hidden = false;

  message($("#customerAuthMessage"), "");
}

// Display the sign-in form.
function showCustomerSignIn() {
  $("#customerAuthPanel").hidden = false;
  $("#customerAccountPanel").hidden = true;

  $("#customerSignInPanel").hidden = false;
  $("#customerSignUpPanel").hidden = true;

  message($("#customerAuthMessage"), "");
}

// CUSTOMER REGISTRATION
async function customerSignUp(event) {
  event.preventDefault();

  if (!supabaseConfigured) {
    message(
      $("#customerAuthMessage"),
      "The shop database is not configured.",
      true
    );
    return;
  }

  const form = event.currentTarget;
  const formData = new FormData(form);

  const name = String(formData.get("name") || "").trim();
  const email = String(formData.get("email") || "").trim();
  const password = String(formData.get("password") || "");
  const confirmPassword = String(formData.get("confirmPassword") || "");

  if (name.length < 2) {
    message(
      $("#customerAuthMessage"),
      "Please enter your full name.",
      true
    );
    return;
  }

  if (password.length < 8) {
    message(
      $("#customerAuthMessage"),
      "Your password must contain at least 8 characters.",
      true
    );
    return;
  }

  if (password !== confirmPassword) {
    message(
      $("#customerAuthMessage"),
      "The passwords do not match.",
      true
    );
    return;
  }

  const button = form.querySelector('button[type="submit"]');

  button.disabled = true;
  button.textContent = "Creating account...";

  message($("#customerAuthMessage"), "Creating your account...");

  try {
    const { data, error } = await customerSupabase.auth.signUp({
      email,
      password,
      options: {
        data: {
          full_name: name
        },
        emailRedirectTo:
          window.location.origin + window.location.pathname
      }
    });

    if (error) throw error;

    if (data.session && data.user) {
      // This happens when email confirmation is not required.
      updateCustomerInterface(data.user);
      form.reset();

      $("#customerAuthPanel").hidden = true;
      $("#customerAccountPanel").hidden = false;

      message(
        $("#customerAccountMessage"),
        "Your account has been created successfully!"
      );
    } else {
      // Email confirmation is required.
      form.reset();

      message(
        $("#customerAuthMessage"),
        "Your registration was successful! Please check your email and click the verification link. After verifying your email, return here and sign in."
      );

      setTimeout(() => {
        showCustomerSignIn();
      }, 7000);
    }
  } catch (error) {
    console.error("Customer registration error:", error);

    message(
      $("#customerAuthMessage"),
      error.message || "Unable to create your account. Please try again.",
      true
    );
  } finally {
    button.disabled = false;
    button.textContent = "Create Account";
  }
}

// CUSTOMER SIGN IN
async function customerSignIn(event) {
  event.preventDefault();

  if (!supabaseConfigured) {
    message(
      $("#customerAuthMessage"),
      "The shop database is not configured.",
      true
    );
    return;
  }

  const form = event.currentTarget;
  const formData = new FormData(form);

  const email = String(formData.get("email") || "").trim();
  const password = String(formData.get("password") || "");

  const button = form.querySelector('button[type="submit"]');

  button.disabled = true;
  button.textContent = "Signing in...";

  message($("#customerAuthMessage"), "Checking your account...");

  try {
    const { data, error } =
      await customerSupabase.auth.signInWithPassword({
        email,
        password
      });

    if (error) throw error;

    updateCustomerInterface(data.user);

    form.reset();

    $("#customerAuthPanel").hidden = true;
    $("#customerAccountPanel").hidden = false;

    message(
      $("#customerAccountMessage"),
      "You have signed in successfully!"
    );
  } catch (error) {
    console.error("Customer sign-in error:", error);

    message(
      $("#customerAuthMessage"),
      error.message || "Sign in failed. Please check your email and password.",
      true
    );
  } finally {
    button.disabled = false;
    button.textContent = "Sign In";
  }
}

// CUSTOMER SIGN OUT
async function customerLogout() {
  const button = $("#customerLogout");

  button.disabled = true;
  button.textContent = "Signing out...";

  try {
    const { error } = await customerSupabase.auth.signOut();

    if (error) throw error;

    updateCustomerInterface(null);

    showCustomerSignIn();

    message(
      $("#customerAuthMessage"),
      "You have signed out successfully."
    );
  } catch (error) {
    console.error("Customer sign-out error:", error);

    message(
      $("#customerAccountMessage"),
      error.message || "Unable to sign out. Please try again.",
      true
    );
  } finally {
    button.disabled = false;
    button.textContent = "Sign Out";
  }
}

// RESTORE CUSTOMER SESSION WHEN THE WEBSITE OPENS
async function initializeCustomerAuth() {
  try {
    const { data, error } =
      await customerSupabase.auth.getSession();

    if (error) throw error;

    updateCustomerInterface(data.session?.user || null);

    customerSupabase.auth.onAuthStateChange(
      (event, session) => {
        updateCustomerInterface(session?.user || null);
      }
    );
  } catch (error) {
    console.error("Customer session error:", error);
    updateCustomerInterface(null);
  }
}

// ==========================================
// START WEBSITE
// ==========================================

if ("serviceWorker" in navigator) {
  window.addEventListener("load", async () => {
    try {
      await navigator.serviceWorker.register("./sw.js");
      console.log("Service worker registered successfully.");
    } catch (error) {
      console.error("Service worker registration failed:", error);
    }
  });
}

setupBasicPage();

if (supabaseConfigured) {
  loadProducts();

  // Initialise customer login and restore their session.
  initializeCustomerAuth();

  // Existing seller authentication listener.
  supabase.auth.onAuthStateChange((event, session) => {
    if (event === "SIGNED_OUT" && !$("#sellerDashboard")?.hidden) {
      $("#sellerLoginPanel").hidden = false;
      $("#sellerDashboard").hidden = true;
    }
  });
} else {
  const grid = $("#productGrid");

  if (grid) {
    grid.innerHTML = `
      <div class="empty-state">
        <p>Welcome to Tanisha Silk Thread Jewellery!</p>
        <p>Our collection will appear here once the shop is connected.</p>
      </div>`;
  }
}
