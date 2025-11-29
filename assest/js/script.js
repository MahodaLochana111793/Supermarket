/* DailyMart POS - script.js
   Full CRUD (products, customers, orders), cart with multiple qty,
   subtotal, tax, final total, localStorage persistence.
*/

// ---------- Utilities ----------
const $ = (id) => document.getElementById(id);
const format = (n) => Number(n).toFixed(2);

// ---------- Storage keys ----------
const KEY_PRODUCTS = "dm_products";
const KEY_CUSTOMERS = "dm_customers";
const KEY_ORDERS = "dm_orders";

// ---------- Default data ----------
const defaultProducts = [
  { id: 1, name: "Milk 1L", price: 2.0, stock: 20, category: "Dairy" },
  { id: 2, name: "Eggs (6)", price: 1.8, stock: 30, category: "Dairy" },
  { id: 3, name: "Bread Loaf", price: 1.2, stock: 25, category: "Grocery" },
  { id: 4, name: "Bananas (kg)", price: 1.5, stock: 50, category: "Produce" },
];
const defaultCustomers = [{ id: 1, name: "Walk-in Customer", phone: "" }];

// ---------- App state ----------
let products =
  JSON.parse(localStorage.getItem(KEY_PRODUCTS) || "null") ||
  defaultProducts.slice();
let customers =
  JSON.parse(localStorage.getItem(KEY_CUSTOMERS) || "null") ||
  defaultCustomers.slice();
let orders = JSON.parse(localStorage.getItem(KEY_ORDERS) || "null") || [];
let cart = {}; // { productId: qty }

// ---------- Save helpers ----------
function saveAll() {
  localStorage.setItem(KEY_PRODUCTS, JSON.stringify(products));
  localStorage.setItem(KEY_CUSTOMERS, JSON.stringify(customers));
  localStorage.setItem(KEY_ORDERS, JSON.stringify(orders));
}

// ---------- Render products grid ----------
function renderProducts(filter = "") {
  const container = $("product-list");
  container.innerHTML = "";
  const search = filter.trim().toLowerCase();

  products
    .filter(
      (p) =>
        p.name.toLowerCase().includes(search) ||
        p.category.toLowerCase().includes(search)
    )
    .forEach((p) => {
      const div = document.createElement("div");
      div.className = "product";
      div.innerHTML = `
        <div class="title">${escapeHtml(p.name)}</div>
        <div class="meta">${escapeHtml(p.category)} • Rs ${format(
        p.price
      )}</div>
        <div class="row">
          <input type="number" min="1" max="${Math.max(
            1,
            p.stock
          )}" value="1" data-id="${p.id}" />
          <button data-id="${p.id}">Add to cart</button>
        </div>`;
      // add listeners
      div.querySelector("button").addEventListener("click", () => {
        const qty = parseInt(div.querySelector("input").value) || 1;
        addToCart(p.id, qty);
      });
      container.appendChild(div);
    });
}

// ---------- Escape HTML (simple) ----------
function escapeHtml(s) {
  return String(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

// ---------- Add to cart ----------
function addToCart(productId, qty) {
  productId = Number(productId);
  qty = Number(qty);
  if (!products.find((p) => p.id === productId))
    return alert("Product not found");
  cart[productId] = (cart[productId] || 0) + qty;
  renderCart();
}

// ---------- Render cart ----------
function renderCart() {
  const list = $("cart-list");
  list.innerHTML = "";
  const ids = Object.keys(cart).map((k) => Number(k));
  if (ids.length === 0) {
    list.innerHTML = '<div class="small">Cart is empty</div>';
    updateTotals();
    return;
  }

  ids.forEach((id) => {
    const p = products.find((x) => x.id === id);
    const qty = cart[id];
    const row = document.createElement("div");
    row.className = "cart-item";
    row.innerHTML = `
      <div>
        <div style="font-weight:600">${escapeHtml(p.name)}</div>
        <div class="meta">Rs ${format(p.price)} • Stock: ${p.stock}</div>
      </div>
      <div style="display:flex;gap:8px;align-items:center">
        <input type="number" min="0" max="${
          p.stock + qty
        }" value="${qty}" data-id="${id}" />
        <div style="min-width:70px;text-align:right">Rs ${format(
          p.price * qty
        )}</div>
        <button data-id="${id}" class="remove">Remove</button>
      </div>`;
    // qty change
    row.querySelector("input").addEventListener("change", (e) => {
      const v = Number(e.target.value) || 0;
      if (v <= 0) {
        delete cart[id];
      } else cart[id] = v;
      renderCart();
    });
    // remove
    row.querySelector(".remove").addEventListener("click", () => {
      delete cart[id];
      renderCart();
    });
    list.appendChild(row);
  });
  updateTotals();
}

// ---------- Totals ----------
function computeSubtotal() {
  return Object.keys(cart).reduce((sum, k) => {
    const p = products.find((x) => x.id === Number(k));
    return sum + (p ? p.price * cart[k] : 0);
  }, 0);
}
function updateTotals() {
  const subtotal = computeSubtotal();
  const tax = subtotal * 0.12; // 12%
  const final = subtotal + tax;
  $("subtotal").textContent = format(subtotal);
  $("tax").textContent = format(tax);
  $("final").textContent = format(final);
}

// ---------- Complete order ----------
function completeOrder() {
  const ids = Object.keys(cart);
  if (ids.length === 0) return alert("Cart is empty");

  // Optional customer
  const custId = Number($("select-customer").value) || null;
  const subtotal = computeSubtotal();
  const tax = subtotal * 0.12;
  const final = subtotal + tax;

  // Build order items list snapshot
  const items = ids.map((k) => {
    const pid = Number(k);
    const p = products.find((x) => x.id === pid);
    return { id: pid, name: p.name, price: p.price, qty: cart[k] };
  });

  // Update stock (decrement)
  items.forEach((it) => {
    const prod = products.find((p) => p.id === it.id);
    if (prod) prod.stock = Math.max(0, prod.stock - it.qty);
  });

  const order = {
    id: Date.now(),
    time: new Date().toLocaleString(),
    items,
    subtotal: format(subtotal),
    tax: format(tax),
    total: format(final),
    customerId: custId,
  };

  orders.unshift(order); // add to top
  saveAll();
  cart = {};
  renderCart();
  renderOrders();
  renderProducts($("search").value || "");
  populateCustomersSelect();
  alert("Order completed and saved.");
}

// ---------- Render orders list ----------
function renderOrders() {
  const ul = $("order-list");
  ul.innerHTML = "";
  orders.forEach((o) => {
    const li = document.createElement("li");
    const cust = customers.find((c) => c.id === o.customerId);
    li.innerHTML = `
      <div>
        <div style="font-weight:600">Order #${o.id} — Rs ${o.total}</div>
        <div class="small">${o.time} ${cust ? "• " + cust.name : ""}</div>
      </div>
      <div>
        <button data-id="${o.id}" class="view">View</button>
        <button data-id="${o.id}" class="del">Delete</button>
      </div>
    `;
    li.querySelector(".view").addEventListener("click", () => viewOrder(o.id));
    li.querySelector(".del").addEventListener("click", () => {
      if (!confirm("Delete order?")) return;
      orders = orders.filter((x) => x.id !== o.id);
      saveAll();
      renderOrders();
      renderOrdersRecent();
    });
    ul.appendChild(li);
  });
  renderOrdersRecent();
}

function renderOrdersRecent() {
  const ul = $("orders-recent");
  ul.innerHTML = "";
  orders.slice(0, 6).forEach((o) => {
    const li = document.createElement("li");
    li.innerHTML = `<span>Order ${o.id}</span><strong>Rs ${o.total}</strong>`;
    ul.appendChild(li);
  });
}

function viewOrder(orderId) {
  const o = orders.find((x) => x.id === orderId);
  if (!o) return alert("Order not found");
  const lines = o.items.map(
    (it) => `${it.name} x${it.qty} — Rs ${format(it.price * it.qty)}`
  );
  alert(
    `Order #${o.id}\n${o.time}\n\n${lines.join("\n")}\n\nSubtotal: Rs ${
      o.subtotal
    }\nTax: Rs ${o.tax}\nTotal: Rs ${o.total}`
  );
}

// ---------- Product CRUD ----------
function addProduct() {
  const name = $("p-name").value.trim();
  const price = parseFloat($("p-price").value);
  const stock = parseInt($("p-stock").value) || 0;
  const category = $("p-category").value;

  if (!name || !price || price <= 0)
    return alert("Enter valid product name and price");

  const id = Date.now();
  products.push({ id, name, price: Number(price), stock, category });
  saveAll();
  $("p-name").value = "";
  $("p-price").value = "";
  $("p-stock").value = "";
  renderProducts($("search").value || "");
  renderProductAdmin();
}

function renderProductAdmin() {
  const ul = $("product-admin");
  ul.innerHTML = "";
  products.forEach((p) => {
    const li = document.createElement("li");
    li.innerHTML = `<div>${escapeHtml(p.name)} <small class="small">Rs ${format(
      p.price
    )} • ${p.stock} in stock • ${escapeHtml(p.category)}</small></div>
      <div>
        <button data-id="${p.id}" class="edit">Edit</button>
        <button data-id="${p.id}" class="delete">Delete</button>
      </div>`;
    li.querySelector(".delete").addEventListener("click", () => {
      if (!confirm("Delete product?")) return;
      products = products.filter((x) => x.id !== p.id);
      saveAll();
      renderProducts($("search").value || "");
      renderProductAdmin();
    });
    li.querySelector(".edit").addEventListener("click", () =>
      editProduct(p.id)
    );
    ul.appendChild(li);
  });
}

function editProduct(id) {
  const p = products.find((x) => x.id === id);
  if (!p) return;
  const name = prompt("Product name", p.name);
  if (name === null) return;
  const price = parseFloat(prompt("Price", p.price));
  if (isNaN(price)) return alert("Invalid price");
  const stock = parseInt(prompt("Stock", p.stock));
  p.name = name.trim();
  p.price = Number(price);
  p.stock = isNaN(stock) ? p.stock : stock;
  saveAll();
  renderProducts($("search").value || "");
  renderProductAdmin();
}

// ---------- Customer CRUD ----------
function addCustomer() {
  const name = $("c-name").value.trim();
  const phone = $("c-phone").value.trim();
  if (!name) return alert("Enter a customer name");
  const id = Date.now();
  customers.push({ id, name, phone });
  saveAll();
  $("c-name").value = "";
  $("c-phone").value = "";
  renderCustomers();
  populateCustomersSelect();
}

function renderCustomers() {
  const ul = $("customer-list");
  ul.innerHTML = "";
  customers.forEach((c) => {
    const li = document.createElement("li");
    li.innerHTML = `<div>${escapeHtml(
      c.name
    )} <small class="small">${escapeHtml(c.phone)}</small></div>
      <div>
        <button data-id="${c.id}" class="edit">Edit</button>
        <button data-id="${c.id}" class="del">Delete</button>
      </div>`;
    li.querySelector(".del").addEventListener("click", () => {
      if (!confirm("Delete customer?")) return;
      customers = customers.filter((x) => x.id !== c.id);
      saveAll();
      renderCustomers();
      populateCustomersSelect();
    });
    li.querySelector(".edit").addEventListener("click", () => {
      const name = prompt("Customer name", c.name);
      if (name === null) return;
      const phone = prompt("Phone", c.phone);
      c.name = name.trim();
      c.phone = phone ? phone.trim() : "";
      saveAll();
      renderCustomers();
      populateCustomersSelect();
    });
    ul.appendChild(li);
  });
}

function populateCustomersSelect() {
  const sel = $("select-customer");
  sel.innerHTML = '<option value="">Select customer (optional)</option>';
  customers.forEach((c) => {
    const opt = document.createElement("option");
    opt.value = c.id;
    opt.textContent = `${c.name}${c.phone ? " • " + c.phone : ""}`;
    sel.appendChild(opt);
  });
}

// ---------- Orders render will reuse renderOrders()

// ---------- Search ----------
$("search").addEventListener("input", (e) => renderProducts(e.target.value));

// ---------- Complete order button ----------
$("complete-order").addEventListener("click", completeOrder);

// ---------- Add product / customer listeners ----------
$("add-product").addEventListener("click", addProduct);
$("add-customer").addEventListener("click", addCustomer);

// ---------- Reset demo storage (for convenience) ----------
$("clear-storage").addEventListener("click", () => {
  if (
    !confirm(
      "Reset demo data? This will remove products, customers, and orders."
    )
  )
    return;
  localStorage.removeItem(KEY_PRODUCTS);
  localStorage.removeItem(KEY_CUSTOMERS);
  localStorage.removeItem(KEY_ORDERS);
  location.reload();
});

// ---------- Init ----------
function init() {
  // Save defaults if missing
  saveAll();
  renderProducts();
  renderProductAdmin();
  renderCart();
  renderCustomers();
  renderOrders();
  populateCustomersSelect();
}
init();
