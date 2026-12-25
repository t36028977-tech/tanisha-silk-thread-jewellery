import {
  supabase,
  customerSupabase,
  supabaseConfigured
} from "./supabase.js";

// ==========================================
// TANISHA SILK THREAD JEWELLERY
// COMPLETE WEBSITE SCRIPT
// ==========================================

const SELLER_USER_ID = "ce33cf54-de8e-4c22-8103-11e46d990e70";
const IMAGE_BUCKET = "product-images";
const SHOP_WHATSAPP = "919080881602";
const SHOP_UPI_ID = "tarunsabari4797-1@okaxis";
const SHOP_PAYEE_NAME = "Tanisha Silk Thread Jewellery";
const VAPID_PUBLIC_KEY = "BCz5-WWefWvj0uEF6gvY_rL8pBK4jGo1RcclIi2JuGzbwCv-iDbeE3rDJMWRuUwQDNP4z_Gwb_6a13pbPiHXuF8";

const POLICIES = {
  privacy: {
    title: "Privacy Policy",
    html: `
      <p>Tanisha Silk Thread Jewellery respects your privacy and collects only the information needed to process orders, answer enquiries, and improve your shopping experience.</p>
      <h3>Information We Collect</h3>
      <ul>
        <li>Account details (such as name and email address) when you sign up or sign in.</li>
        <li>Order and delivery details (name, mobile number, delivery address, and selected items).</li>
      </ul>
      <h3>How We Use Information</h3>
      <p>Your information is used strictly to fulfill orders, coordinate UPI/WhatsApp payment confirmation, and provide customer support. We do not sell your personal data to third parties.</p>
    `
  },
  returns: {
    title: "Return, Refund and Cancellation Policy",
    html: `
      <p>Because silk thread jewellery and floral accessories are handcrafted—often made to order—please review our policy carefully before ordering.</p>
      <h3>Cancellations</h3>
      <p>Order cancellation requests are accepted only before dispatch. Contact us on WhatsApp as soon as possible with your order ID.</p>
      <h3>Returns &amp; Refunds</h3>
      <ul>
        <li>Eligible only for items received damaged, defective, or incorrect.</li>
        <li>Share an unboxing video and clear photos within 24 hours of delivery.</li>
        <li>Custom or personalized orders are non-returnable unless damaged in transit.</li>
      </ul>
    `
  },
  shipping: {
    title: "Shipping and Delivery Policy",
    html: `
      <p>Orders are packed carefully to protect delicate threads, beads, and floral details during transit.</p>
      <h3>Processing &amp; Dispatch</h3>
      <p>Ready-to-ship items are typically dispatched within 1–3 business days; custom or bulk bridal orders may take longer as confirmed by the seller.</p>
      <h3>Delivery Charges &amp; Timelines</h3>
      <p>Shipping fees (if applicable) and estimated delivery timelines depend on location and courier availability and are confirmed at order confirmation.</p>
    `
  },
  terms: {
    title: "Terms and Conditions",
    html: `
      <p>By browsing or placing an order request on Tanisha Silk Thread Jewellery, you agree to these terms.</p>
      <ul>
        <li>Product availability and stock are subject to real-time confirmation.</li>
        <li>Minor variations in colour, finish, or thread shade can occur due to lighting, screens, and handmade craftsmanship.</li>
        <li>Orders are confirmed once availability and payment details are verified.</li>
      </ul>
    `
  },
  grievance: {
    title: "Contact and Grievance Redressal",
    html: `
      <p>For order updates, payment screenshot sharing, or complaints, reach out to our support and grievance team:</p>
      <ul>
        <li><strong>Shop:</strong> Tanisha Silk Thread Jewellery</li>
        <li><strong>WhatsApp Support:</strong> <a href="https://wa.me/${SHOP_WHATSAPP}" target="_blank" rel="noopener">+91 90808 81602</a></li>
        <li><strong>Response Window:</strong> We aim to acknowledge grievances within 48 business hours.</li>
      </ul>
    `
  },
  business: {
    title: "Business Information",
    html: `
      <ul>
        <li><strong>Business Name:</strong> Tanisha Silk Thread Jewellery</li>
        <li><strong>Category:</strong> Handcrafted Silk Thread Jewellery &amp; Accessories</li>
        <li><strong>Location:</strong> Chennai, Tamil Nadu, India</li>
        <li><strong>UPI Payee Name:</strong> ${SHOP_PAYEE_NAME}</li>
      </ul>
    `
  }
};

let products = [];
let cart = [];
let viewerImages = [];
let viewerIndex = 0;
let customerUser = null;
let sellerOrdersCache = [];

// ==========================================
// COMMON HELPERS
// ==========================================

const $ = (selector) => document.querySelector(selector);

const money = (amount) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2
  }).format(Number(amount) || 0);

const escapeHTML = (value = "") =>
  String(value).replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  })[char]);

const imageURL = (path) => {
  if (!path) return "";

  return supabase.storage
    .from(IMAGE_BUCKET)
    .getPublicUrl(path).data.publicUrl;
};

const getStock = (product) => Math.max(0, Number(product?.stock) || 0);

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

function openPolicyModal(policyKey) {
  const policy = POLICIES[policyKey];
  if (!policy) return;

  const title = $("#policyModalTitle");
  const body = $("#policyModalBody");

  if (title) title.textContent = policy.title;
  if (body) body.innerHTML = policy.html;

  openModal("policyModal");
}

function updateWhatsAppLink() {
  const link = $("#whatsappLink");

  if (link) {
    link.href = `https://wa.me/${SHOP_WHATSAPP}`;
  }
}

function formatDate(value) {
  if (!value) return "Date unavailable";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "Date unavailable";
  }

  return date.toLocaleString("en-IN", {
    dateStyle: "medium",
    timeStyle: "short"
  });
}

// ==========================================
// SELLER PUSH NOTIFICATIONS
// ==========================================

function urlBase64ToUint8Array(base64String) {
  const padding = "=".repeat((4 - base64String.length % 4) % 4);

  const base64 = (base64String + padding)
    .replace(/-/g, "+")
    .replace(/_/g, "/");

  const rawData = window.atob(base64);

  return Uint8Array.from(
    rawData,
    char => char.charCodeAt(0)
  );
}

async function enableSellerPushNotifications() {
  await verifySeller();

  if (!("serviceWorker" in navigator) ||
      !("PushManager" in window)) {
    throw new Error("Push notifications are not supported.");
  }

  const permission = await Notification.requestPermission();

  if (permission !== "granted") {
    throw new Error("Notification permission was not granted.");
  }

  const registration = await navigator.serviceWorker.ready;

  let subscription =
    await registration.pushManager.getSubscription();

  if (!subscription) {
    subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey:
        urlBase64ToUint8Array(VAPID_PUBLIC_KEY)
    });
  }

  const { error } = await supabase
    .from("push_subscriptions")
    .upsert({
      user_id: SELLER_USER_ID,
      endpoint: subscription.endpoint,
      subscription: subscription.toJSON()
    }, {
      onConflict: "endpoint"
    });

  if (error) throw error;

  return "Seller notifications enabled successfully!";
}

// ==========================================
// BASIC PAGE SETUP
// ==========================================

function setupBasicPage() {

  if ($("#year")) {
    $("#year").textContent = new Date().getFullYear();
  }

  updateWhatsAppLink();

  document.querySelectorAll("[data-policy]").forEach(button => {
    button.addEventListener("click", () => {
      openPolicyModal(button.dataset.policy);
    });
  });

  $("#sellerOpen")?.addEventListener("click", openSeller);
  $("#footerSeller")?.addEventListener("click", openSeller);

  // Customer authentication
  $("#customerSignInOpen")?.addEventListener("click", openCustomerAccount);
  $("#customerSignUpOpen")?.addEventListener("click", openCustomerSignUp);
  $("#showCustomerSignUp")?.addEventListener("click", showCustomerSignUp);
  $("#showCustomerSignIn")?.addEventListener("click", showCustomerSignIn);
  $("#customerSignInForm")?.addEventListener("submit", customerSignIn);
  $("#customerSignUpForm")?.addEventListener("submit", customerSignUp);
  $("#customerLogout")?.addEventListener("click", customerLogout);

  // Shopping cart
  $("#cartOpen")?.addEventListener("click", () => {
    renderCart();
    openModal("cartOverlay");
  });

  $("#checkoutOpen")?.addEventListener("click", () => {
    if (!cart.length) {
      alert("Your shopping bag is empty.");
      return;
    }

    if ($("#checkoutTotal")) {
      $("#checkoutTotal").textContent = money(cartTotal());
    }

    const upiBox = $("#upiPaymentBox");
    if (upiBox) upiBox.hidden = true;
    message($("#checkoutMessage"), "");

    openModal("checkoutModal");
  });

  // Mobile menu
  $("#menuToggle")?.addEventListener("click", () => {
    $(".main-nav")?.classList.toggle("open");
  });

  document.querySelectorAll(".main-nav a").forEach(link => {
    link.addEventListener("click", () => {
      $(".main-nav")?.classList.remove("open");
    });
  });

  // Close buttons
  document.querySelectorAll("[data-close]").forEach(button => {
    button.addEventListener("click", () => {
      closeModal(button.dataset.close);
    });
  });

  [
    "cartOverlay",
    "checkoutModal",
    "sellerModal",
    "customerModal",
    "policyModal"
  ].forEach(id => {
    document.getElementById(id)?.addEventListener("click", event => {
      if (event.target.id === id) closeModal(id);
    });
  });

  // Search and filters
  $("#searchInput")?.addEventListener("input", renderProducts);
  $("#categoryFilter")?.addEventListener("change", renderProducts);
  $("#sortFilter")?.addEventListener("change", renderProducts);

  // Forms
  $("#checkoutForm")?.addEventListener("submit", placeOrder);
  $("#sellerLoginForm")?.addEventListener("submit", sellerLogin);
  $("#forgotPassword")?.addEventListener("click", resetPassword);
  $("#sellerLogout")?.addEventListener("click", sellerLogout);

  // Notifications
  $("#enableNotifications")?.addEventListener("click", async () => {
    const button = $("#enableNotifications");
    const status = $("#notificationMessage");

    if (button) button.disabled = true;

    if (status) {
      status.textContent = "Enabling notifications...";
    }

    try {
      const result = await enableSellerPushNotifications();

      if (status) status.textContent = result;

    } catch (error) {
      console.error(error);

      if (status) {
        status.textContent =
          error.message || "Unable to enable notifications.";
      }

    } finally {
      if (button) button.disabled = false;
    }
  });

  // Seller product management
  $("#productForm")?.addEventListener("submit", saveProduct);
  $("#cancelEdit")?.addEventListener("click", clearProductForm);

  document.querySelectorAll("[data-tab]").forEach(button => {
    button.addEventListener("click", () => {
      switchTab(button.dataset.tab);
    });
  });

  // Image viewer
  $("#viewerClose")?.addEventListener("click", closeViewer);
  $("#viewerPrev")?.addEventListener("click", () => moveViewer(-1));
  $("#viewerNext")?.addEventListener("click", () => moveViewer(1));

  $("#imageViewer")?.addEventListener("click", event => {
    if (event.target.id === "imageViewer") closeViewer();
  });

  // Product grid
  $("#productGrid")?.addEventListener("click", event => {
    const addButton = event.target.closest("[data-add]");

    if (addButton) {
      addToCart(addButton.dataset.add);
      return;
    }

    const photo = event.target.closest("[data-view]");

    if (photo) {
      const product = products.find(
        item => item.id === photo.dataset.view
      );

      if (product) openViewer(product);
    }
  });

  // Cart quantity controls
  $("#cartItems")?.addEventListener("click", event => {
    const button = event.target.closest("[data-cart-action]");
    if (!button) return;

    const id = button.dataset.id;
    const action = button.dataset.cartAction;
    const product = products.find(item => item.id === id);
    const maxStock = getStock(product);

    if (action === "remove") {
      cart = cart.filter(item => item.id !== id);

    } else {
      const item = cart.find(entry => entry.id === id);

      if (item) {
        if (action === "increase") {
          if (item.quantity >= maxStock) {
            alert(`Only ${maxStock} left in stock.`);
            return;
          }
          item.quantity++;
        } else {
          item.quantity--;
        }

        if (item.quantity <= 0) {
          cart = cart.filter(entry => entry.id !== id);
        }
      }
    }

    renderCart();
  });

  // Seller product actions
  $("#sellerProducts")?.addEventListener("click", event => {
    const button = event.target.closest("[data-product-action]");
    if (!button) return;

    const id = button.dataset.id;

    if (button.dataset.productAction === "edit") {
      editProduct(id);
    }

    if (button.dataset.productAction === "delete") {
      deleteProduct(id);
    }
  });

  // Seller order status
  $("#sellerOrders")?.addEventListener("change", updateOrderStatus);

  // Refresh seller orders
  $("#refreshSellerOrders")?.addEventListener("click", loadSellerOrders);
}

// ==========================================
// CUSTOMER PRODUCTS
// ==========================================

async function loadProducts() {
  const grid = $("#productGrid");

  if (!supabaseConfigured) {
    if (grid) {
      grid.innerHTML = `
        <div class="empty-state">
          <p>Website setup is not complete yet.</p>
          <p>Please connect Supabase.</p>
        </div>
      `;
    }
    return;
  }

  const { data, error } = await supabase
    .from("products")
    .select("*")
    .eq("active", true)
    .order("created_at", { ascending: false });

  if (error) {
    console.error(error);

    if (grid) {
      grid.innerHTML = `
        <div class="empty-state">
          Unable to load products.
        </div>
      `;
    }

    return;
  }

  products = data || [];

  renderCategories();
  renderProducts();
  renderCart();
}

function renderCategories() {
  const select = $("#categoryFilter");
  if (!select) return;

  const previous = select.value;

  const categories = [
    ...new Set(
      products.map(p => p.category).filter(Boolean)
    )
  ].sort((a, b) => a.localeCompare(b));

  select.innerHTML =
    '<option value="">All categories</option>' +
    categories.map(category => `
      <option value="${escapeHTML(category)}">
        ${escapeHTML(category)}
      </option>
    `).join("");

  if (categories.includes(previous)) {
    select.value = previous;
  }
}

function renderProducts() {
  const grid = $("#productGrid");
  if (!grid) return;

  const search =
    ($("#searchInput")?.value || "").trim().toLowerCase();

  const category = $("#categoryFilter")?.value || "";
  const sort = $("#sortFilter")?.value || "newest";

  let filtered = products.filter(product => {
    const searchable =
      `${product.name} ${product.description || ""} ${product.category || ""}`
        .toLowerCase();

    return searchable.includes(search) &&
      (!category || product.category === category);
  });

  if (sort === "low") {
    filtered.sort((a, b) => Number(a.price) - Number(b.price));
  }

  if (sort === "high") {
    filtered.sort((a, b) => Number(b.price) - Number(a.price));
  }

  if (sort === "newest") {
    filtered.sort(
      (a, b) => new Date(b.created_at) - new Date(a.created_at)
    );
  }

  if (!filtered.length) {
    grid.innerHTML = `
      <div class="empty-state">
        No jewellery found.
      </div>
    `;
    return;
  }

  grid.innerHTML = filtered.map(product => {
    const paths = Array.isArray(product.image_paths)
      ? product.image_paths
      : [];

    const photo = paths.length ? imageURL(paths[0]) : "";
    const stock = getStock(product);
    const outOfStock = stock <= 0;

    return `
      <article class="product-card">

        <div class="product-photo"
             data-view="${escapeHTML(product.id)}">

          ${
            photo
              ? `<img src="${escapeHTML(photo)}"
                      alt="${escapeHTML(product.name)}"
                      loading="lazy">`
              : `<div class="photo-placeholder">T</div>`
          }

        </div>

        <div class="product-info">

          <span class="product-category">
            ${escapeHTML(product.category || "Jewellery")} ·
            ${outOfStock ? "Out of stock" : `${stock} in stock`}
          </span>

          <h3>${escapeHTML(product.name)}</h3>

          <p class="product-description">
            ${escapeHTML(product.description || "")}
          </p>

          <div class="product-bottom">

            <span class="price">
              ${money(product.price)}
            </span>

            <button class="add-button"
                    data-add="${escapeHTML(product.id)}"
                    type="button"
                    ${outOfStock ? "disabled" : ""}>
              ${outOfStock ? "Sold out" : "Add to bag +"}
            </button>

          </div>
        </div>
      </article>
    `;
  }).join("");
}

// ==========================================
// SHOPPING CART
// ==========================================

function addToCart(id) {
  const product = products.find(item => item.id === id);
  if (!product) return;

  const stock = getStock(product);
  if (stock <= 0) {
    if ($("#shopMessage")) {
      $("#shopMessage").textContent = `${product.name} is currently out of stock.`;
    }
    return;
  }

  const existing = cart.find(item => item.id === id);

  if (existing) {
    if (existing.quantity >= stock) {
      if ($("#shopMessage")) {
        $("#shopMessage").textContent = `Only ${stock} of ${product.name} available in stock.`;
      }
      return;
    }
    existing.quantity++;
  } else {
    cart.push({ id, quantity: 1 });
  }

  renderCart();

  if ($("#shopMessage")) {
    $("#shopMessage").textContent =
      `${product.name} added to your shopping bag.`;
  }
}

function cartTotal() {
  return cart.reduce((total, item) => {
    const product = products.find(p => p.id === item.id);

    return total +
      (product ? Number(product.price) * item.quantity : 0);
  }, 0);
}

function renderCart() {
  const container = $("#cartItems");
  if (!container) return;

  cart = cart
    .map(item => {
      const product = products.find(p => p.id === item.id);
      if (!product) return null;
      const maxStock = getStock(product);
      if (maxStock <= 0) return null;
      return { ...item, quantity: Math.min(item.quantity, maxStock) };
    })
    .filter(Boolean);

  if (!cart.length) {
    container.innerHTML = `
      <div class="empty-state">
        Your shopping bag is empty.
      </div>
    `;

  } else {
    container.innerHTML = cart.map(item => {
      const product = products.find(p => p.id === item.id);

      const path = product?.image_paths?.[0];
      const photo = path ? imageURL(path) : "";

      return `
        <div class="cart-row">

          ${
            photo
              ? `<img class="cart-thumb"
                      src="${escapeHTML(photo)}"
                      alt="">`
              : `<div class="cart-thumb photo-placeholder">T</div>`
          }

          <div>
            <h4>${escapeHTML(product.name)}</h4>
            <small>${money(product.price)} · ${getStock(product)} left</small>

            <div class="quantity-controls">

              <button type="button"
                      data-cart-action="decrease"
                      data-id="${escapeHTML(item.id)}">−</button>

              <span>${item.quantity}</span>

              <button type="button"
                      data-cart-action="increase"
                      data-id="${escapeHTML(item.id)}">+</button>

            </div>
          </div>

          <button class="remove-item"
                  type="button"
                  data-cart-action="remove"
                  data-id="${escapeHTML(item.id)}">
            ×
          </button>

        </div>
      `;
    }).join("");
  }

  const total = money(cartTotal());

  if ($("#cartTotal")) {
    $("#cartTotal").textContent = total;
  }

  if ($("#checkoutTotal")) {
    $("#checkoutTotal").textContent = total;
  }

  if ($("#cartCount")) {
    $("#cartCount").textContent =
      cart.reduce((sum, item) => sum + item.quantity, 0);
  }
}

// ==========================================
// CUSTOMER CHECKOUT
// ==========================================

async function placeOrder(event) {
  event.preventDefault();

  if (!supabaseConfigured) {
    message(
      $("#checkoutMessage"),
      "The shop database is not connected.",
      true
    );
    return;
  }

  if (!cart.length) {
    message(
      $("#checkoutMessage"),
      "Your shopping bag is empty.",
      true
    );
    return;
  }

  const form = event.currentTarget;
  const button = form.querySelector('button[type="submit"]');
  const formData = new FormData(form);

  const customerName =
    String(formData.get("name") || "").trim();

  const phone =
    String(formData.get("phone") || "").trim();

  const address =
    String(formData.get("address") || "").trim();

  if (!customerName || !phone || !address) {
    message(
      $("#checkoutMessage"),
      "Please complete all delivery details.",
      true
    );
    return;
  }

  const consentChecked = Boolean(formData.get("consent"));

  if (!consentChecked) {
    message(
      $("#checkoutMessage"),
      "Please agree to the Privacy Policy and consent to the processing of your details to place your order.",
      true
    );
    return;
  }

  button.disabled = true;
  button.textContent = "Placing order...";

  try {
    const items = cart.map(item => ({
      product_id: item.id,
      quantity: item.quantity
    }));

    const finalAmount = cartTotal().toFixed(2);

    const { data, error } = await supabase.rpc(
      "place_order",
      {
        p_customer_name: customerName,
        p_phone: phone,
        p_address: address,
        p_items: items
      }
    );

    if (error) throw error;

    const orderId = typeof data === "string"
      ? data
      : data?.id || data?.order_id || "";

    cart = [];
    renderCart();
    form.reset();

    await loadProducts();
    if ($("#sellerDashboard") && !$("#sellerDashboard").hidden) {
      await loadSellerProducts();
    }

    message(
      $("#checkoutMessage"),
      `Your order was submitted successfully! ${
        orderId ? `Order reference: ${orderId}` : ""
      }`
    );

    const note = `Order ${orderId || "Tanisha"}`;
    const upiURL =
      `upi://pay?pa=${encodeURIComponent(SHOP_UPI_ID)}` +
      `&pn=${encodeURIComponent(SHOP_PAYEE_NAME)}` +
      `&am=${finalAmount}` +
      `&cu=INR` +
      `&tn=${encodeURIComponent(note)}`;

    const upiBox = $("#upiPaymentBox");
    const upiButton = $("#upiPayButton");

    if (upiBox && upiButton) {
      if ($("#displayUpiId")) $("#displayUpiId").textContent = SHOP_UPI_ID;
      if ($("#displayUpiAmount")) $("#displayUpiAmount").textContent = money(finalAmount);
      upiButton.href = upiURL;
      upiBox.hidden = false;
    }

    const copyBtn = $("#copyUpiButton");
    if (copyBtn) {
      copyBtn.textContent = "Copy UPI ID";
      copyBtn.onclick = async () => {
        try {
          await navigator.clipboard.writeText(SHOP_UPI_ID);
          copyBtn.textContent = "UPI ID copied!";
        } catch {
          copyBtn.textContent = SHOP_UPI_ID;
        }
      };
    }

    const waProof = $("#upiWhatsappProof");
    if (waProof) {
      const proofText = encodeURIComponent(
        `Hi ${SHOP_PAYEE_NAME}, I placed Order ${orderId || ""} for ₹${finalAmount}. Sharing my UPI payment screenshot.`
      );
      waProof.href = `https://wa.me/${SHOP_WHATSAPP}?text=${proofText}`;
    }

    window.dispatchEvent(
      new CustomEvent("tanisha-order-placed", {
        detail: { orderId }
      })
    );

  } catch (error) {
    console.error("Order placement error:", error);

    message(
      $("#checkoutMessage"),
      error.message ||
        "Unable to place your order. Please try again.",
      true
    );

  } finally {
    button.disabled = false;
    button.textContent = "Place order";
  }
}

// ==========================================
// SELLER LOGIN AND AUTHENTICATION
// ==========================================

async function verifySeller() {
  if (!supabaseConfigured ||
      SELLER_USER_ID.startsWith("YOUR_")) {
    throw new Error("Seller configuration is incomplete.");
  }

  const {
    data: { user },
    error
  } = await supabase.auth.getUser();

  if (error || !user || user.id !== SELLER_USER_ID) {
    throw new Error("You are not authorised.");
  }

  return user;
}

async function openSeller() {
  openModal("sellerModal");

  if (!supabaseConfigured) {
    message(
      $("#loginMessage"),
      "Please connect Supabase first.",
      true
    );
    return;
  }

  const {
    data: { user }
  } = await supabase.auth.getUser();

  if (user && user.id === SELLER_USER_ID) {
    await showSellerDashboard();

  } else {
    $("#sellerLoginPanel").hidden = false;
    $("#sellerDashboard").hidden = true;
  }
}

async function sellerLogin(event) {
  event.preventDefault();

  const loginForm = event.currentTarget;

  if (!loginForm) {
    console.error("Seller login form was not found.");
    return;
  }

  if (!supabaseConfigured) {
    message(
      $("#loginMessage"),
      "Seller setup is incomplete.",
      true
    );
    return;
  }

  const formData = new FormData(loginForm);

  const email = String(formData.get("email") || "").trim();
  const password = String(formData.get("password") || "");

  const button = loginForm.querySelector(
    'button[type="submit"]'
  );

  const originalButtonText =
    button?.textContent || "Sign In";

  if (button) {
    button.disabled = true;
    button.textContent = "Signing in...";
  }

  message($("#loginMessage"), "Signing in...");

  try {
    const { data, error } = await supabase.auth
      .signInWithPassword({
        email,
        password
      });

    if (error) throw error;

    if (!data.user || data.user.id !== SELLER_USER_ID) {
      await supabase.auth.signOut();

      throw new Error(
        "This account is not authorised to manage this shop."
      );
    }

    loginForm.reset();

    await showSellerDashboard();

  } catch (error) {
    console.error("Seller login error:", error);

    message(
      $("#loginMessage"),
      error.message || "Login failed.",
      true
    );

  } finally {
    if (button) {
      button.disabled = false;
      button.textContent = originalButtonText;
    }
  }
}

async function resetPassword() {
  const email =
    $("#sellerLoginForm")?.elements.email?.value.trim();

  if (!email) {
    message(
      $("#loginMessage"),
      "Enter your seller email first.",
      true
    );
    return;
  }

  const { error } = await supabase.auth
    .resetPasswordForEmail(email);

  if (error) {
    message(
      $("#loginMessage"),
      "Unable to send reset email.",
      true
    );
  } else {
    message(
      $("#loginMessage"),
      "If recovery is enabled, a reset email will be sent."
    );
  }
}

async function sellerLogout() {
  await supabase.auth.signOut();

  if ($("#sellerLoginPanel")) {
    $("#sellerLoginPanel").hidden = false;
  }

  if ($("#sellerDashboard")) {
    $("#sellerDashboard").hidden = true;
  }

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
  document.querySelectorAll(".tab-panel").forEach(panel => {
    panel.hidden = panel.id !== tabId;
  });

  document.querySelectorAll("[data-tab]").forEach(button => {
    button.classList.toggle(
      "active",
      button.dataset.tab === tabId
    );
  });

  if (tabId === "ordersTab") {
    loadSellerOrders();
  }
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

    if ($("#sellerProducts")) {
      $("#sellerProducts").textContent =
        "Unable to load seller products.";
    }
  }
}

function renderSellerProducts() {
  const container = $("#sellerProducts");
  if (!container) return;

  const list = window.__sellerProducts || [];

  if (!list.length) {
    container.innerHTML = `
      <div class="empty-state">
        No products added yet.
      </div>
    `;
    return;
  }

  container.innerHTML = list.map(product => {
    const path = product.image_paths?.[0];
    const photo = path ? imageURL(path) : "";
    const stock = getStock(product);

    return `
      <div class="seller-item">

        ${
          photo
            ? `<img src="${escapeHTML(photo)}" alt="">`
            : `<div class="seller-item-photo photo-placeholder">T</div>`
        }

        <div class="seller-item-info">

          <strong>${escapeHTML(product.name)}</strong>

          <small>
            ${money(product.price)} ·
            Stock: ${stock} ·
            ${escapeHTML(product.category || "")} ·
            ${product.active ? "Active" : "Hidden"}
          </small>

        </div>

        <div class="seller-item-actions">

          <button type="button"
                  data-product-action="edit"
                  data-id="${escapeHTML(product.id)}">
            Edit
          </button>

          <button type="button"
                  data-product-action="delete"
                  data-id="${escapeHTML(product.id)}">
            Delete
          </button>

        </div>
      </div>
    `;
  }).join("");
}

function editProduct(id) {
  const product =
    (window.__sellerProducts || []).find(item => item.id === id);

  if (!product) return;

  const form = $("#productForm");

  form.elements.id.value = product.id;
  form.elements.name.value = product.name;
  form.elements.description.value = product.description || "";
  form.elements.price.value = product.price;
  form.elements.stock.value = getStock(product);
  form.elements.category.value = product.category || "";
  form.elements.images.value = "";

  $("#productFormTitle").textContent = "Edit product";

  message($("#productMessage"), "Editing " + product.name);

  $("#productsTab")?.scrollIntoView({
    behavior: "smooth",
    block: "start"
  });
}

function clearProductForm() {
  const form = $("#productForm");
  if (!form) return;

  form.reset();

  form.elements.id.value = "";
  form.elements.stock.value = "1";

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
    const description =
      String(formData.get("description") || "").trim();

    const category =
      String(formData.get("category") || "").trim();

    const price = Number(formData.get("price"));
    const stock = Number(formData.get("stock"));

    const files = Array.from(
      form.elements.images.files || []
    );

    if (!name || !category ||
        !Number.isFinite(price) || price < 0 ||
        !Number.isInteger(stock) || stock < 0) {
      throw new Error("Enter a valid product name, category, price and stock.");
    }

    if (files.length > 5) {
      throw new Error("You can upload up to 5 images.");
    }

    if (files.some(file => file.size > 5 * 1024 * 1024)) {
      throw new Error("Each image must be 5 MB or smaller.");
    }

    if (files.some(file => !file.type.startsWith("image/"))) {
      throw new Error("Please select image files only.");
    }

    button.disabled = true;
    button.textContent = "Saving...";

    const existing =
      (window.__sellerProducts || []).find(item => item.id === id);

    let imagePaths = existing?.image_paths || [];

    for (const file of files) {
      const safeName = file.name.replace(
        /[^a-zA-Z0-9._-]/g,
        "_"
      );

      const path =
        `${user.id}/${crypto.randomUUID()}-${safeName}`;

      const { error } = await supabase.storage
        .from(IMAGE_BUCKET)
        .upload(path, file, { upsert: false });

      if (error) throw error;

      imagePaths.push(path);
    }

    if (imagePaths.length > 5) {
      throw new Error(
        "A product can have no more than 5 images in total."
      );
    }

    const productData = {
      name,
      description,
      price,
      stock,
      category,
      image_paths: imagePaths,
      active: true
    };

    const result = id
      ? await supabase.from("products")
          .update(productData).eq("id", id)
      : await supabase.from("products")
          .insert(productData);

    if (result.error) throw result.error;

    clearProductForm();

    message(
      $("#productMessage"),
      "Product saved successfully!"
    );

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
  if (!confirm("Are you sure you want to delete this product?")) {
    return;
  }

  try {
    await verifySeller();

    const product =
      (window.__sellerProducts || []).find(item => item.id === id);

    if (!product) return;

    const { error } = await supabase
      .from("products")
      .delete()
      .eq("id", id);

    if (error) throw error;

    await Promise.all([
      loadSellerProducts(),
      loadProducts(),
      loadSellerOrders()
    ]);

    message(
      $("#productMessage"),
      "Product deleted successfully."
    );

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
// SELLER CUSTOMER ORDERS WITH REAL IMAGES
// ==========================================

async function loadSellerOrders() {
  const container = $("#sellerOrders");
  if (!container) return;

  try {
    await verifySeller();

    container.innerHTML = `
      <div class="empty-state">
        Loading customer orders...
      </div>
    `;

    const { data: orders, error: orderError } = await supabase
      .from("orders")
      .select("*, order_items(*)")
      .order("created_at", { ascending: false });

    if (orderError) throw orderError;

    const orderList = orders || [];

    sellerOrdersCache = orderList;

    const productIds = [
      ...new Set(
        orderList.flatMap(order =>
          (order.order_items || [])
            .map(item => item.product_id)
            .filter(Boolean)
        )
      )
    ];

    let productMap = {};

    if (productIds.length) {
      const { data: productData, error: productError } =
        await supabase
          .from("products")
          .select("id, name, image_paths, price")
          .in("id", productIds);

      if (productError) throw productError;

      productMap = Object.fromEntries(
        (productData || []).map(product => [
          product.id,
          product
        ])
      );
    }

    renderSellerOrders(orderList, productMap);

  } catch (error) {
    console.error("Seller orders error:", error);

    container.innerHTML = `
      <div class="empty-state">
        Unable to load orders.
        Please refresh and try again.
      </div>
    `;
  }
}

function renderSellerOrders(orders, productMap = {}) {
  const container = $("#sellerOrders");
  if (!container) return;

  if (!orders.length) {
    container.innerHTML = `
      <div class="empty-state">
        <h3>No customer orders yet</h3>
        <p>New orders will appear here.</p>
      </div>
    `;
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

  container.innerHTML = orders.map(order => {

    const items = order.order_items || [];

    const orderItemsHTML = items.map(item => {

      const product = productMap[item.product_id] || {};

      const name =
        product.name ||
        item.product_name ||
        "Jewellery product";

      const paths = Array.isArray(product.image_paths)
        ? product.image_paths
        : [];

      const photo = paths.length
        ? imageURL(paths[0])
        : "";

      const quantity = Number(item.quantity) || 1;

      const unitPrice = Number(
        item.price ?? product.price ?? 0
      );

      return `
        <div class="order-product-row">

          <div class="order-product-photo">

            ${
              photo
                ? `<img
                     src="${escapeHTML(photo)}"
                     alt="${escapeHTML(name)}"
                     loading="lazy"
                   >`
                : `<div class="photo-placeholder">T</div>`
            }

          </div>

          <div class="order-product-info">

            <strong>${escapeHTML(name)}</strong>

            <small>Quantity: ${quantity}</small>

            <small>Unit price: ${money(unitPrice)}</small>

            <strong>${money(unitPrice * quantity)}</strong>

          </div>

        </div>
      `;
    }).join("");

    const phone = String(order.phone || "").replace(/\D/g, "");

    const whatsapp = phone
      ? `
        <a
          class="plain-link order-whatsapp"
          href="https://wa.me/${escapeHTML(phone)}"
          target="_blank"
          rel="noopener"
        >
          Contact customer on WhatsApp
        </a>
      `
      : "";

    return `
      <article class="order-card">

        <div class="order-top">

          <div>
            <span class="order-label">
              CUSTOMER ORDER
            </span>

            <h3>
              ${escapeHTML(order.customer_name || "Customer")}
            </h3>

            <small>
              ${escapeHTML(formatDate(order.created_at))}
            </small>
          </div>

          <strong class="order-total">
            ${money(order.total)}
          </strong>

        </div>

        <div class="order-details">

          <p>
            <strong>Order ID:</strong>
            ${escapeHTML(order.id)}
          </p>

          <p>
            <strong>Phone:</strong>
            ${escapeHTML(order.phone || "Not provided")}
          </p>

          <p>
            <strong>Delivery address:</strong>
            ${escapeHTML(order.address || "Not provided")}
          </p>

        </div>

        <div class="order-products">

          <h4>Products ordered</h4>

          ${
            orderItemsHTML ||
            '<p>No product details available.</p>'
          }

        </div>

        ${whatsapp}

        <div class="order-status-section">

          <label>
            Update order status
          </label>

          <select
            data-order-id="${escapeHTML(order.id)}"
            data-previous-status="${escapeHTML(order.status || "Pending")}"
            aria-label="Update order status"
          >

            ${statuses.map(status => `
              <option
                value="${status}"
                ${
                  String(order.status || "Pending").toLowerCase()
                    === status.toLowerCase()
                    ? "selected"
                    : ""
                }
              >
                ${status}
              </option>
            `).join("")}

          </select>

        </div>

      </article>
    `;
  }).join("");
}

// ==========================================
// ORDER STATUS UPDATES
// ==========================================

async function updateOrderStatus(event) {
  const select = event.target.closest("[data-order-id]");
  if (!select) return;

  const orderId = select.dataset.orderId;
  const previousStatus = select.dataset.previousStatus;

  try {
    await verifySeller();

    select.disabled = true;

    const { error } = await supabase
      .from("orders")
      .update({
        status: select.value
      })
      .eq("id", orderId);

    if (error) throw error;

    select.dataset.previousStatus = select.value;

    const order = sellerOrdersCache.find(
      item => String(item.id) === String(orderId)
    );

    if (order) order.status = select.value;

    message(
      $("#productMessage"),
      "Order status updated successfully!"
    );

  } catch (error) {
    console.error(error);

    alert(
      error.message ||
      "Unable to update order status."
    );

    select.value = previousStatus || "Pending";

  } finally {
    select.disabled = false;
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

  if ($("#viewerCounter")) {
    $("#viewerCounter").textContent =
      `${viewerIndex + 1} / ${viewerImages.length}`;
  }
}

function moveViewer(direction) {
  if (!viewerImages.length) return;

  viewerIndex =
    (viewerIndex + direction + viewerImages.length)
      % viewerImages.length;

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
// CUSTOMER ACCOUNT INTERFACE
// ==========================================

function updateCustomerInterface(user) {
  customerUser = user || null;

  const signIn = $("#customerSignInOpen");
  const signUp = $("#customerSignUpOpen");

  const authPanel = $("#customerAuthPanel");
  const accountPanel = $("#customerAccountPanel");

  if (customerUser) {
    if (signIn) signIn.textContent = "My Account";
    if (signUp) signUp.hidden = true;

    if (authPanel) authPanel.hidden = true;
    if (accountPanel) accountPanel.hidden = false;

    if ($("#customerAccountEmail")) {
      $("#customerAccountEmail").textContent =
        customerUser.email || "";
    }

  } else {
    if (signIn) signIn.textContent = "Sign In";
    if (signUp) signUp.hidden = false;

    if (authPanel) authPanel.hidden = false;
    if (accountPanel) accountPanel.hidden = true;
  }
}

function openCustomerAccount() {
  openModal("customerModal");

  if (customerUser) {
    $("#customerAuthPanel").hidden = true;
    $("#customerAccountPanel").hidden = false;

    if ($("#customerAccountEmail")) {
      $("#customerAccountEmail").textContent =
        customerUser.email || "";
    }

  } else {
    showCustomerSignIn();
  }
}

function openCustomerSignUp() {
  openModal("customerModal");

  if (customerUser) {
    openCustomerAccount();
    return;
  }

  showCustomerSignUp();
}

function showCustomerSignUp() {
  $("#customerAuthPanel").hidden = false;
  $("#customerAccountPanel").hidden = true;

  $("#customerSignInPanel").hidden = true;
  $("#customerSignUpPanel").hidden = false;

  message($("#customerAuthMessage"), "");
}

function showCustomerSignIn() {
  $("#customerAuthPanel").hidden = false;
  $("#customerAccountPanel").hidden = true;

  $("#customerSignInPanel").hidden = false;
  $("#customerSignUpPanel").hidden = true;

  message($("#customerAuthMessage"), "");
}

// ==========================================
// CUSTOMER REGISTRATION
// ==========================================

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
  const confirmPassword =
    String(formData.get("confirmPassword") || "");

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
      "Password must contain at least 8 characters.",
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

  const consentChecked = Boolean(formData.get("consent"));

  if (!consentChecked) {
    message(
      $("#customerAuthMessage"),
      "Please agree to the Privacy Policy and consent to the processing of your details before creating an account.",
      true
    );
    return;
  }

  const button = form.querySelector('button[type="submit"]');

  button.disabled = true;
  button.textContent = "Creating account...";

  try {
    const { data, error } =
      await customerSupabase.auth.signUp({
        email,
        password,
        options: {
          data: { full_name: name },
          emailRedirectTo:
            window.location.origin + window.location.pathname
        }
      });

    if (error) throw error;

    form.reset();

    if (data.session && data.user) {
      updateCustomerInterface(data.user);

      $("#customerAuthPanel").hidden = true;
      $("#customerAccountPanel").hidden = false;

      message(
        $("#customerAccountMessage"),
        "Your account has been created successfully!"
      );

    } else {
      message(
        $("#customerAuthMessage"),
        "Registration successful! Please verify your email and then sign in."
      );

      setTimeout(showCustomerSignIn, 7000);
    }

  } catch (error) {
    console.error(error);

    message(
      $("#customerAuthMessage"),
      error.message || "Unable to create your account.",
      true
    );

  } finally {
    button.disabled = false;
    button.textContent = "Create Account";
  }
}

// ==========================================
// CUSTOMER SIGN IN
// ==========================================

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
    console.error(error);

    message(
      $("#customerAuthMessage"),
      error.message || "Sign in failed.",
      true
    );

  } finally {
    button.disabled = false;
    button.textContent = "Sign In";
  }
}

// ==========================================
// CUSTOMER LOGOUT
// ==========================================

async function customerLogout() {
  const button = $("#customerLogout");

  button.disabled = true;
  button.textContent = "Signing out...";

  try {
    const { error } =
      await customerSupabase.auth.signOut();

    if (error) throw error;

    updateCustomerInterface(null);
    showCustomerSignIn();

    message(
      $("#customerAuthMessage"),
      "You have signed out successfully."
    );

  } catch (error) {
    console.error(error);

    message(
      $("#customerAccountMessage"),
      error.message || "Unable to sign out.",
      true
    );

  } finally {
    button.disabled = false;
    button.textContent = "Sign Out";
  }
}

// ==========================================
// RESTORE CUSTOMER SESSION
// ==========================================

async function initializeCustomerAuth() {
  try {
    const { data, error } =
      await customerSupabase.auth.getSession();

    if (error) throw error;

    updateCustomerInterface(
      data.session?.user || null
    );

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
// REAL-TIME SELLER ORDER UPDATES
// ==========================================

let sellerOrderChannel = null;

async function enableSellerRealtimeOrders() {
  await verifySeller();

  if (sellerOrderChannel) return;

  sellerOrderChannel = supabase
    .channel("tanisha-seller-orders")
    .on(
      "postgres_changes",
      {
        event: "*",
        schema: "public",
        table: "orders"
      },
      () => {
        if ($("#sellerDashboard") &&
            !$("#sellerDashboard").hidden) {
          loadSellerOrders();
        }
      }
    )
    .subscribe();
}

function disableSellerRealtimeOrders() {
  if (sellerOrderChannel) {
    supabase.removeChannel(sellerOrderChannel);
    sellerOrderChannel = null;
  }
}

// ==========================================
// WEBSITE INITIALIZATION
// ==========================================

if ("serviceWorker" in navigator) {
  window.addEventListener("load", async () => {
    try {
      await navigator.serviceWorker.register("./sw.js");

      console.log("Service worker registered successfully.");

    } catch (error) {
      console.error(
        "Service worker registration failed:",
        error
      );
    }
  });
}

setupBasicPage();

if (supabaseConfigured) {

  loadProducts();

  initializeCustomerAuth();

  supabase.auth.onAuthStateChange((event, session) => {

    if (event === "SIGNED_OUT") {
      disableSellerRealtimeOrders();

      if ($("#sellerDashboard")) {
        $("#sellerLoginPanel").hidden = false;
        $("#sellerDashboard").hidden = true;
      }
    }

    if (event === "SIGNED_IN" &&
        session?.user?.id === SELLER_USER_ID) {
      enableSellerRealtimeOrders().catch(console.error);
    }

  });

  window.addEventListener("tanisha-order-placed", () => {
    if ($("#sellerDashboard") &&
        !$("#sellerDashboard").hidden) {
      loadSellerOrders();
    }
  });

} else {

  const grid = $("#productGrid");

  if (grid) {
    grid.innerHTML = `
      <div class="empty-state">
        <p>Welcome to Tanisha Silk Thread Jewellery!</p>
        <p>Our collection will appear here once the shop is connected.</p>
      </div>
    `;
  }

}
