"use strict";

(async function initializeStaffDashboard() {
    await window.restaurantReady;
    if (document.body.dataset.page !== "staff") return;

    const api = window.restaurantApi;
    const formatPrice = window.restaurantFormatPrice;
    const categoryName = window.restaurantCategoryName;
    const loginPanel = document.querySelector("#staff-login");
    const dashboard = document.querySelector("#staff-dashboard");
    const message = document.querySelector("#staff-message");
    const content = document.querySelector("#staff-content");
    let currentUser = null;
    let pollTimer = null;
    let menuItems = [];
    let siteSettings = {};
    let serverOrders = [];
    let serverPage = "take_order";
    let cashierData = { orders: [], reservations: [] };
    let cashierPage = "menu";

    const escapeHtml = value => String(value).replace(/[&<>"']/g, character => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        "\"": "&quot;",
        "'": "&#39;"
    })[character]);
    const roleLabels = {
        server: "Serveur / serveuse",
        cashier: "Administration et caisse",
        kitchen: "Cuisine"
    };
    const roleSelect = document.querySelector("#staff-role");
    const requestedRole = new URLSearchParams(window.location.search).get("role");
    const hasRequestedRole = Object.prototype.hasOwnProperty.call(roleLabels, requestedRole);
    if (hasRequestedRole) {
        document.body.classList.add("staff-login-transition");
        roleSelect.value = requestedRole;
        document.querySelector("#staff-role-field").hidden = true;
        const selectedRole = document.querySelector("#staff-login-role");
        selectedRole.textContent = `Connexion : ${roleLabels[requestedRole]}`;
        selectedRole.hidden = false;
    }
    const statusLabels = {
        pending_validation: "À valider par le serveur",
        accepted: "Transmise en cuisine",
        preparing: "En préparation",
        ready: "Prête",
        rejected: "Refusée",
        pending: "À confirmer",
        confirmed: "Confirmée",
        cancelled: "Annulée",
        issued: "À régler",
        paid: "Réglée"
    };
    const notify = (text, isError = false) => {
        message.textContent = text;
        message.classList.toggle("error", isError);
        message.classList.add("visible");
    };
    const setBusy = (button, busy) => {
        if (button) button.disabled = busy;
    };

    async function checkSession() {
        try {
            currentUser = await api("/api/auth/me");
            showDashboard();
        } catch (error) {
            if (error.status !== 401) notify(error.message, true);
        }
    }

    function showDashboard(animateLogin = false) {
        if (!currentUser) {
            loginPanel.hidden = false;
            dashboard.hidden = true;
            document.body.classList.remove("staff-authenticated");
            return;
        }
        loginPanel.hidden = !animateLogin;
        dashboard.hidden = false;
        document.body.classList.toggle("staff-authenticated", Boolean(currentUser));
        message.classList.remove("visible", "error");
        if (animateLogin) {
            loginPanel.classList.add("is-closing");
            dashboard.classList.add("is-entering");
            dashboard.addEventListener("animationend", event => {
                if (event.target !== dashboard) return;
                loginPanel.hidden = true;
                loginPanel.classList.remove("is-closing");
                dashboard.classList.remove("is-entering");
            }, { once: true });
        }
        document.querySelector("#staff-role-label").textContent = roleLabels[currentUser.role];
        document.querySelector("#staff-user-label").textContent = `Bonjour ${currentUser.username}`;
        refreshDashboard();
        window.clearInterval(pollTimer);
        pollTimer = window.setInterval(() => {
            if (!content.contains(document.activeElement)) refreshDashboard();
        }, 15000);
    }

    async function refreshDashboard() {
        try {
            if (currentUser.role === "cashier") {
                const results = await Promise.all([
                    api("/api/staff/orders"),
                    api("/api/staff/reservations"),
                    api("/api/staff/menu"),
                    api("/api/config")
                ]);
                menuItems = results[2];
                siteSettings = results[3];
                cashierData = { orders: results[0], reservations: results[1] };
                content.innerHTML = renderCashier(results[0], results[1], menuItems, siteSettings);
                bindDashboardForms();
            } else {
                const results = await Promise.all([
                    api("/api/staff/orders"),
                    api("/api/menu")
                ]);
                menuItems = results[1];
                serverOrders = results[0];
                content.innerHTML = currentUser.role === "server"
                    ? renderServer(serverOrders, menuItems)
                    : renderKitchen(results[0]);
                bindDashboardForms();
            }
        } catch (error) {
            notify(error.message, true);
        }
    }

    function renderMenuChoices(items) {
        if (!items.length) return `<p class="staff-empty">La carte est vide. La caisse doit d’abord créer des plats avec leurs prix.</p>`;
        return `<div class="staff-menu-choices">${items.map(item => `<label class="staff-menu-choice">
            <input type="checkbox" name="menuItem" value="${item.id}">
            <span><strong>${escapeHtml(item.name)}</strong><small>${formatPrice(item.priceCents)}</small></span>
            <input type="number" name="quantity-${item.id}" min="1" max="99" value="1" aria-label="Quantité de ${escapeHtml(item.name)}">
        </label>`).join("")}</div>`;
    }

    function renderServer(orders, items) {
        const openOrders = orders.filter(order => !["rejected", "ready"].includes(order.status));
        return `<nav class="admin-page-nav server-page-nav" aria-label="Pages serveur">
            <button type="button" data-server-page="take_order" aria-current="${serverPage === "take_order" ? "page" : "false"}">Prise de commande</button>
            <button type="button" data-server-page="orders" aria-current="${serverPage === "orders" ? "page" : "false"}">Commandes clients${openOrders.length ? `<span class="admin-page-count">${openOrders.length}</span>` : ""}</button>
        </nav>
        <div id="server-page-content">${renderServerPage(serverPage, openOrders, items)}</div>`;
    }

    function renderServerPage(page, openOrders, items) {
        if (page === "orders") {
            return `<section class="staff-panel"><div class="staff-section-heading"><span class="eyebrow">À traiter</span><h3>Commandes clients</h3><p>Consultez et traitez les demandes reçues des clients.</p></div>
                ${renderOrders(openOrders, "server")}
            </section>`;
        }
        return `<section class="staff-panel server-order-panel"><div class="staff-section-heading"><span class="eyebrow">Prise de commande</span><h3>Créer pour un client</h3><p>Renseignez le client, puis sélectionnez les plats à préparer.</p></div>
                <form class="staff-form server-order-form" id="server-order-form">
                    <div class="server-order-details">
                        <div class="form-field"><label for="server-name">Nom du client (facultatif)</label><input id="server-name" name="guestName" maxlength="120"></div>
                        <div class="form-field"><label for="server-phone">Téléphone (facultatif)</label><input id="server-phone" name="guestPhone" type="tel" maxlength="40"></div>
                        <div class="form-field"><label for="server-service">Mode de service</label><select id="server-service" name="serviceMode" required><option value="dine_in">Sur place</option><option value="takeaway">À emporter</option></select></div>
                        <div class="form-field" id="server-table-field"><label for="server-table">Numéro de table (si connu)</label><input id="server-table" name="tableNumber" maxlength="20"></div>
                        <div class="form-field full"><label for="server-notes">Notes (facultatif)</label><textarea id="server-notes" name="notes" rows="2" maxlength="1000"></textarea></div>
                    </div>
                    <fieldset class="staff-choice-field"><legend>Plats commandés</legend>${renderMenuChoices(items)}</fieldset>
                    <button class="button button-gold" type="submit">Envoyer en cuisine et à la caisse</button>
                </form>
            </section>`;
    }

    function renderSiteSettings(settings, section) {
        const textField = (key, label, maxLength, type = "text") => `<div class="form-field"><label for="setting-${key}">${label}</label><input id="setting-${key}" name="${key}" type="${type}" maxlength="${maxLength}" value="${escapeHtml(settings[key] || "")}" required></div>`;
        const imageField = (key, label) => `<div class="form-field upload-field"><label for="setting-${key}">${label}</label><input id="setting-${key}" type="file" accept="image/jpeg,image/png,image/webp" data-image-upload><input type="hidden" name="${key}" data-image-url value="${escapeHtml(settings[key] || "")}"><img class="staff-image-preview" data-image-preview src="${escapeHtml(settings[key] || "")}" alt="Aperçu : ${label}"${settings[key] ? "" : " hidden"}><span class="staff-upload-status" aria-live="polite">JPEG, PNG ou WebP · 8 Mo maximum</span></div>`;
        let title = "";
        let description = "";
        let fields = "";
        if (section === "info") {
            title = "Informations de l’établissement";
            description = "Coordonnées et horaires affichés sur le site.";
            fields = [
                textField("restaurantName", "Nom du restaurant", 120),
                textField("openingYear", "Année d’ouverture", 4),
                textField("address", "Adresse", 200),
                textField("city", "Ville / code postal", 120),
                textField("phone", "Téléphone", 40, "tel"),
                textField("email", "Courriel", 200, "email"),
                textField("openDays", "Jours d’ouverture", 160),
                textField("lunchHours", "Horaires du déjeuner", 100),
                textField("dinnerHours", "Horaires du dîner", 100)
            ].join("");
        } else if (section === "home") {
            title = "Textes de la page d’accueil";
            description = "Modifiez l’accroche, le titre et la présentation visibles sur la page d’accueil.";
            fields = `${textField("heroTagline", "Accroche", 120)}${textField("heroTitle", "Titre principal", 160)}
                <div class="form-field full"><label for="setting-heroDescription">Texte d’accueil</label><textarea id="setting-heroDescription" name="heroDescription" rows="2" maxlength="500" required>${escapeHtml(settings.heroDescription || "")}</textarea></div>
                ${textField("welcomeTitle", "Titre de présentation", 160)}
                <div class="form-field full"><label for="setting-welcomeDescription">Présentation du restaurant</label><textarea id="setting-welcomeDescription" name="welcomeDescription" rows="3" maxlength="700" required>${escapeHtml(settings.welcomeDescription || "")}</textarea></div>`;
        } else {
            title = "Photos du restaurant";
            description = "Sélectionnez une photo depuis votre appareil. JPEG, PNG ou WebP, 8 Mo maximum.";
            fields = [
                imageField("heroImage1", "Photo principale"),
                imageField("heroImage2", "Photo du diaporama 2"),
                imageField("heroImage3", "Photo du diaporama 3"),
                imageField("welcomeImage", "Photo de présentation"),
                imageField("welcomeSecondaryImage", "Photo secondaire"),
                imageField("experienceCuisineImage", "Photo de la cuisine"),
                imageField("experienceRoomImage", "Photo de la salle / du cadre"),
                imageField("experienceTastingImage", "Photo des plats / dégustation")
            ].join("");
        }
        return `<section class="staff-panel site-settings-panel">
            <div class="staff-section-heading"><span class="eyebrow">Administration du site</span><h3>${title}</h3><p>${description}</p></div>
            <form class="staff-form site-settings-form" id="site-settings-form">${fields}
                <div class="staff-form-actions"><button class="button button-gold" type="submit">Enregistrer</button></div>
            </form>
        </section>`;
    }

    function renderKitchen(orders) {
        const kitchenOrders = orders.filter(order => ["accepted", "preparing"].includes(order.status));
        return `<section class="staff-panel"><div class="staff-section-heading"><span class="eyebrow">Bons de préparation</span><h3>Commandes en cuisine</h3><p>Une commande validée par le serveur apparaît ici.</p></div>
            ${renderOrders(kitchenOrders, "kitchen")}
        </section>`;
    }

    function renderCashier(orders, reservations, items, settings) {
        const pages = [
            ["menu", "Carte et plats"],
            ["info", "Établissement"],
            ["home", "Page d’accueil"],
            ["photos", "Photos"],
            ["orders", "Commandes"],
            ["reservations", "Réservations"]
        ];
        const pendingOrders = orders.filter(order => !["rejected", "ready"].includes(order.status)).length;
        const pendingReservations = reservations.filter(reservation => reservation.status === "pending").length;
        return `<nav class="admin-page-nav" aria-label="Pages d’administration">
            ${pages.map(([id, label]) => {
                const count = id === "orders" ? pendingOrders : id === "reservations" ? pendingReservations : 0;
                return `<button type="button" data-admin-page="${id}" aria-current="${cashierPage === id ? "page" : "false"}">${label}${count ? `<span class="admin-page-count">${count}</span>` : ""}</button>`;
            }).join("")}
        </nav>
        <div id="cashier-page-content">${renderCashierPage(cashierPage, orders, reservations, items, settings)}</div>`;
    }

    function renderCashierPage(page, orders, reservations, items, settings) {
        if (page === "info" || page === "home" || page === "photos") {
            return renderSiteSettings(settings, page);
        }
        if (page === "orders") {
            return `<section class="staff-panel"><div class="staff-section-heading"><span class="eyebrow">Suivi des commandes</span><h3>Caisse et facturation</h3></div>${renderOrders(orders, "cashier")}</section>`;
        }
        if (page === "reservations") {
            return `<section class="staff-panel"><div class="staff-section-heading"><span class="eyebrow">Accueil</span><h3>Demandes de réservation</h3></div>${renderReservations(reservations)}</section>`;
        }
        return `<section class="staff-panel"><div class="staff-section-heading"><span class="eyebrow">Carte publique</span><h3>Gérer les plats et les tarifs</h3></div>
                <form class="staff-form menu-admin-form" id="menu-admin-form">
                    <input type="hidden" name="id">
                    <div class="form-field"><label for="menu-category">Catégorie</label><select id="menu-category" name="category" required><option value="entrees">Entrées</option><option value="plats">Plats</option><option value="desserts">Desserts</option><option value="menus">Menus dégustation</option></select></div>
                    <div class="form-field"><label for="menu-name">Nom</label><input id="menu-name" name="name" maxlength="120" required></div>
                    <div class="form-field full"><label for="menu-description">Description</label><textarea id="menu-description" name="description" rows="3" maxlength="2000" required></textarea></div>
                    <div class="form-field full"><label for="menu-ingredients">Ingrédients (facultatif)</label><textarea id="menu-ingredients" name="ingredients" rows="2" maxlength="1000"></textarea></div>
                    <div class="form-field"><label for="menu-price">Prix (${escapeHtml(window.restaurantCurrency || "") || "montant"})</label><input id="menu-price" name="price" type="number" min="0.01" step="0.01" required></div>
                    <div class="form-field"><label for="menu-allergens">Allergènes (facultatif)</label><input id="menu-allergens" name="allergens" maxlength="500"></div>
                    <div class="form-field full upload-field"><label for="menu-image">Photo du plat (facultatif)</label><input id="menu-image" type="file" accept="image/jpeg,image/png,image/webp" data-image-upload><input type="hidden" name="imageUrl" data-image-url><img class="staff-image-preview" data-image-preview alt="Aperçu de la photo du plat" hidden><span class="staff-upload-status" aria-live="polite">JPEG, PNG ou WebP · 8 Mo maximum</span></div>
                    <label class="staff-checkbox"><input type="checkbox" name="available" checked> Visible et commandable</label>
                    <div class="staff-form-actions"><button class="button button-gold" type="submit">Enregistrer le plat</button><button class="staff-cancel-edit" id="cancel-menu-edit" type="button" hidden>Annuler la modification</button></div>
                </form>
                <div class="staff-menu-admin-list">${renderMenuAdminItems(items)}</div>
        </section>`;
    }

    function renderMenuAdminItems(items) {
        if (!items.length) return `<p class="staff-empty">Aucun plat enregistré. Ajoutez la carte réelle du restaurant ici.</p>`;
        return items.map(item => `<article class="staff-menu-admin-item">
            <div><strong>${escapeHtml(item.name)}</strong><span>${categoryName(item.category)} · ${formatPrice(item.priceCents)} · ${item.available ? "Publié" : "Masqué"}</span></div>
            <div class="staff-inline-actions"><button type="button" data-menu-edit="${item.id}">Modifier</button>${item.available ? `<button type="button" data-menu-disable="${item.id}">Masquer</button>` : ""}</div>
        </article>`).join("");
    }

    function renderOrders(orders, role) {
        if (!orders.length) return `<p class="staff-empty">Aucune commande à afficher.</p>`;
        return `<div class="staff-order-list">${orders.map(order => {
            const table = order.tableNumber ? `Table ${escapeHtml(order.tableNumber)}` : order.serviceMode === "dine_in" ? "Sur place · table à attribuer" : "À emporter";
            const itemsMarkup = order.items.map(item => `<li>${item.quantity} × ${escapeHtml(item.name)} <span>${formatPrice(item.priceCents * item.quantity)}</span></li>`).join("");
            let actions = "";
            if (role === "server" && order.status === "pending_validation") {
                actions = `<button type="button" data-order-action="accept" data-id="${order.id}">Valider et envoyer en cuisine</button><button type="button" class="button-subtle" data-order-action="reject" data-id="${order.id}">Refuser</button>`;
            } else if (role === "kitchen") {
                actions = `<button type="button" data-order-action="kitchen" data-id="${order.id}">${order.status === "accepted" ? "Commencer la préparation" : "Marquer comme prête"}</button><button type="button" class="button-subtle" data-print-order="${order.id}">Imprimer le bon</button>`;
            } else if (role === "cashier") {
                actions = order.invoiceId
                    ? `<button type="button" data-print-invoice="${order.id}">Imprimer le ticket ${escapeHtml(order.invoiceNumber)}</button>${order.invoiceStatus === "issued" ? `<button type="button" data-invoice-pay="${order.invoiceId}">Enregistrer le règlement</button>` : `<span class="paid-label">Réglée</span>`}`
                    : ["accepted", "preparing", "ready"].includes(order.status)
                        ? `<button type="button" data-create-invoice="${order.id}">Émettre le ticket provisoire</button>`
                        : "";
            }
            return `<article class="staff-order-card">
                <div class="staff-order-heading"><div><strong>Commande n°${order.id}</strong><span>${table} · ${escapeHtml(order.guestName || "Client")}</span></div><span class="staff-status status-${order.status}">${statusLabels[order.status] || escapeHtml(order.status)}</span></div>
                ${order.guestPhone ? `<p class="staff-contact">Contact : ${escapeHtml(order.guestPhone)}</p>` : ""}
                <ul class="staff-order-items">${itemsMarkup}</ul>
                ${order.notes ? `<p class="staff-order-note">Note : ${escapeHtml(order.notes)}</p>` : ""}
                <div class="staff-order-actions">${actions}</div>
            </article>`;
        }).join("")}</div>`;
    }

    function renderReservations(reservations) {
        if (!reservations.length) return `<p class="staff-empty">Aucune demande de réservation.</p>`;
        return `<div class="staff-order-list">${reservations.map(reservation => `<article class="staff-order-card">
            <div class="staff-order-heading"><div><strong>${escapeHtml(reservation.guestName)} · ${reservation.guestCount} personne(s)</strong><span>${escapeHtml(reservation.reservationDate)} à ${escapeHtml(reservation.reservationTime)} · ${escapeHtml(reservation.guestPhone)}</span></div><span class="staff-status status-${reservation.status}">${statusLabels[reservation.status] || escapeHtml(reservation.status)}</span></div>
            ${reservation.notes ? `<p class="staff-order-note">${escapeHtml(reservation.notes)}</p>` : ""}
            ${reservation.status === "pending" ? `<div class="staff-order-actions"><button type="button" data-reservation-action="confirmed" data-id="${reservation.id}">Confirmer</button><button type="button" class="button-subtle" data-reservation-action="cancelled" data-id="${reservation.id}">Annuler</button></div>` : ""}
        </article>`).join("")}</div>`;
    }

    function bindDashboardForms() {
        content.querySelectorAll("#server-order-form, #menu-admin-form, #site-settings-form").forEach(form => {
            form.addEventListener("submit", async event => {
                event.preventDefault();
                if (form.querySelector("input[data-image-upload]:disabled")) {
                    notify("Attendez la fin du téléversement avant d’enregistrer.", true);
                    return;
                }
                if (!form.reportValidity()) return;
                const submitButton = form.querySelector('button[type="submit"]');
                setBusy(submitButton, true);
                try {
                    const values = new FormData(form);
                    if (form.id === "server-order-form") {
                        const selected = Array.from(form.querySelectorAll('input[name="menuItem"]:checked')).map(input => ({
                            menuItemId: Number(input.value),
                            quantity: Number(form.elements[`quantity-${input.value}`].value)
                        }));
                        if (!selected.length) throw new Error("Sélectionnez au moins un plat.");
                        await api("/api/staff/orders", {
                            method: "POST",
                            body: {
                                guestName: values.get("guestName").trim(),
                                guestPhone: values.get("guestPhone").trim(),
                                serviceMode: values.get("serviceMode"),
                                tableNumber: values.get("tableNumber").trim(),
                                notes: values.get("notes").trim(),
                                items: selected
                            }
                        });
                        notify("Commande enregistrée et transmise directement en cuisine et à la caisse.");
                    } else if (form.id === "menu-admin-form") {
                        const id = values.get("id");
                        await api(id ? `/api/menu/${id}` : "/api/menu", {
                            method: id ? "PUT" : "POST",
                            body: {
                                category: values.get("category"),
                                name: values.get("name").trim(),
                                description: values.get("description").trim(),
                                ingredients: values.get("ingredients").trim(),
                                priceCents: Math.round(Number(values.get("price")) * 100),
                                allergens: values.get("allergens").trim(),
                                imageUrl: values.get("imageUrl").trim(),
                                available: values.get("available") === "on"
                            }
                        });
                        notify(id ? "Plat modifié." : "Plat ajouté à la carte publique.");
                    } else {
                        const settings = {
                            ...siteSettings,
                            ...Object.fromEntries(Array.from(values.entries(), ([key, value]) => [key, String(value).trim()]))
                        };
                        siteSettings = await api("/api/staff/site-settings", { method: "PUT", body: settings });
                        notify("Les informations et photos du site ont été enregistrées.");
                    }
                    await refreshDashboard();
                } catch (error) {
                    notify(error.message, true);
                    setBusy(submitButton, false);
                }
            });
        });
    }

    function bindDashboardActions() {
        content.addEventListener("click", async event => {
            const button = event.target.closest("button");
            if (!button) return;
            if (button.dataset.serverPage) {
                serverPage = button.dataset.serverPage;
                content.querySelectorAll("[data-server-page]").forEach(pageButton => {
                    pageButton.setAttribute("aria-current", String(pageButton === button ? "page" : "false"));
                });
                const openOrders = serverOrders.filter(order => !["rejected", "ready"].includes(order.status));
                content.querySelector("#server-page-content").innerHTML = renderServerPage(serverPage, openOrders, menuItems);
                bindDashboardForms();
                return;
            }
            if (button.dataset.adminPage) {
                cashierPage = button.dataset.adminPage;
                content.querySelectorAll("[data-admin-page]").forEach(tab => {
                    tab.setAttribute("aria-current", String(tab === button ? "page" : "false"));
                });
                content.querySelector("#cashier-page-content").innerHTML = renderCashierPage(
                    cashierPage,
                    cashierData.orders,
                    cashierData.reservations,
                    menuItems,
                    siteSettings
                );
                bindDashboardForms();
                return;
            }
            const isDashboardAction = [
                "orderAction",
                "createInvoice",
                "invoicePay",
                "reservationAction",
                "menuDisable",
                "menuEdit",
                "printOrder",
                "printInvoice"
            ].some(action => button.dataset[action]);
            if (!isDashboardAction) return;
            const orderId = button.dataset.id;
            try {
                setBusy(button, true);
                if (button.dataset.orderAction === "accept" || button.dataset.orderAction === "reject") {
                    await api(`/api/orders/${orderId}/${button.dataset.orderAction}`, { method: "POST" });
                } else if (button.dataset.orderAction === "kitchen") {
                    await api(`/api/orders/${orderId}/kitchen`, { method: "POST" });
                } else if (button.dataset.createInvoice) {
                    const invoice = await api(`/api/orders/${button.dataset.createInvoice}/invoice`, { method: "POST" });
                    printInvoice(invoice);
                } else if (button.dataset.invoicePay) {
                    await api(`/api/invoices/${button.dataset.invoicePay}/pay`, { method: "POST" });
                } else if (button.dataset.reservationAction) {
                    await api(`/api/reservations/${orderId}`, { method: "PATCH", body: { status: button.dataset.reservationAction } });
                } else if (button.dataset.menuDisable) {
                    await api(`/api/menu/${button.dataset.menuDisable}`, { method: "DELETE" });
                    notify("Plat masqué de la carte publique.");
                } else if (button.dataset.menuEdit) {
                    editMenuItem(Number(button.dataset.menuEdit));
                    return;
                } else if (button.dataset.printOrder) {
                    const order = (await api("/api/staff/orders")).find(item => item.id === Number(button.dataset.printOrder));
                    if (order) printKitchenTicket(order);
                } else if (button.dataset.printInvoice) {
                    const order = (await api("/api/staff/orders")).find(item => item.id === Number(button.dataset.printInvoice));
                    if (order) printExistingInvoice(order);
                } else {
                    return;
                }
                await refreshDashboard();
            } catch (error) {
                notify(error.message, true);
                setBusy(button, false);
            }
        });

        content.addEventListener("change", async event => {
            const fileInput = event.target.closest('input[type="file"][data-image-upload]');
            if (fileInput) {
                const file = fileInput.files[0];
                if (!file) return;
                const field = fileInput.closest(".upload-field");
                const status = field.querySelector(".staff-upload-status");
                const preview = field.querySelector("[data-image-preview]");
                fileInput.disabled = true;
                status.textContent = "Téléversement en cours…";
                try {
                    const uploaded = await uploadImage(file);
                    field.querySelector("[data-image-url]").value = uploaded.imageUrl;
                    preview.src = uploaded.imageUrl;
                    preview.hidden = false;
                    status.textContent = "Image téléversée. Enregistrez le formulaire pour publier.";
                } catch (error) {
                    status.textContent = error.message;
                    notify(error.message, true);
                } finally {
                    fileInput.value = "";
                    fileInput.disabled = false;
                }
                return;
            }
            if (event.target.id !== "server-service") return;
            const tableField = document.querySelector("#server-table-field");
            const showTable = event.target.value === "dine_in";
            tableField.hidden = !showTable;
            if (!showTable) document.querySelector("#server-table").value = "";
        });
    }

    async function uploadImage(file) {
        const formData = new FormData();
        formData.append("image", file);
        const response = await fetch("/api/staff/images", {
            method: "POST",
            credentials: "same-origin",
            body: formData
        });
        let payload;
        try {
            payload = await response.json();
        } catch (error) {
            throw new Error(`Réponse illisible du serveur (${response.status}).`);
        }
        if (!response.ok) throw new Error(payload.error || `Erreur serveur (${response.status}).`);
        return payload;
    }

    function editMenuItem(id) {
        const item = menuItems.find(candidate => candidate.id === id);
        const form = document.querySelector("#menu-admin-form");
        if (!item || !form) return;
        form.elements.id.value = item.id;
        form.elements.category.value = item.category;
        form.elements.name.value = item.name;
        form.elements.description.value = item.description;
        form.elements.ingredients.value = item.ingredients || "";
        form.elements.price.value = (item.priceCents / 100).toFixed(2);
        form.elements.allergens.value = item.allergens;
        form.elements.imageUrl.value = item.imageUrl || "";
        const imagePreview = form.querySelector("[data-image-preview]");
        imagePreview.src = item.imageUrl || "";
        imagePreview.hidden = !item.imageUrl;
        form.querySelector(".staff-upload-status").textContent = item.imageUrl ? "Photo actuelle chargée." : "JPEG, PNG ou WebP · 8 Mo maximum";
        form.elements.available.checked = item.available;
        form.querySelector('button[type="submit"]').textContent = "Enregistrer les modifications";
        document.querySelector("#cancel-menu-edit").hidden = false;
        form.scrollIntoView({ behavior: "smooth", block: "start" });
    }

    function resetMenuEditor() {
        const form = document.querySelector("#menu-admin-form");
        if (!form) return;
        form.reset();
        form.elements.id.value = "";
        form.elements.imageUrl.value = "";
        const imagePreview = form.querySelector("[data-image-preview]");
        imagePreview.src = "";
        imagePreview.hidden = true;
        form.querySelector(".staff-upload-status").textContent = "JPEG, PNG ou WebP · 8 Mo maximum";
        form.elements.available.checked = true;
        form.querySelector('button[type="submit"]').textContent = "Enregistrer le plat";
        document.querySelector("#cancel-menu-edit").hidden = true;
    }

    function printKitchenTicket(order) {
        const rows = order.items.map(item => `<tr><td>${item.quantity} × ${escapeHtml(item.name)}</td><td>${formatPrice(item.priceCents * item.quantity)}</td></tr>`).join("");
        const location = order.tableNumber ? `Table ${escapeHtml(order.tableNumber)}` : order.serviceMode === "dine_in" ? "Sur place · table à attribuer" : "À emporter";
        printDocument(`<h1>${escapeHtml(document.title.split(" — ")[1] || "Ruch-RestoDA")}</h1><h2>Bon cuisine · commande n°${order.id}</h2><p>${location}</p><p>Client : ${escapeHtml(order.guestName || "Client")}</p><table>${rows}</table>${order.notes ? `<p>Note : ${escapeHtml(order.notes)}</p>` : ""}<p>Reçue : ${new Date(order.createdAt).toLocaleString("fr-FR")}</p>`);
    }

    function printInvoice(invoice) {
        const order = invoice.order;
        const rows = order.items.map(item => `<tr><td>${item.quantity} × ${escapeHtml(item.name)}</td><td>${formatPrice(item.priceCents * item.quantity)}</td></tr>`).join("");
        printDocument(`<h1>${escapeHtml(document.title.split(" — ")[1] || "Ruch-RestoDA")}</h1><h2>Ticket provisoire · ${escapeHtml(invoice.invoiceNumber)}</h2><p>Commande n°${order.id} · ${escapeHtml(order.guestName || "Client")}</p><table>${rows}</table><div class="print-total"><strong>Total</strong><strong>${formatPrice(invoice.totalCents)}</strong></div><p>Document provisoire à compléter selon les obligations fiscales locales.</p>`);
    }

    function printExistingInvoice(order) {
        printInvoice({
            invoiceNumber: order.invoiceNumber,
            totalCents: order.invoiceTotalCents,
            order
        });
    }

    function printDocument(html) {
        const area = document.querySelector("#print-area");
        area.innerHTML = html;
        area.setAttribute("aria-hidden", "false");
        window.print();
        window.addEventListener("afterprint", () => {
            area.innerHTML = "";
            area.setAttribute("aria-hidden", "true");
        }, { once: true });
    }

    document.querySelector("#staff-login-form").addEventListener("submit", async event => {
        event.preventDefault();
        const form = event.currentTarget;
        if (!form.reportValidity()) return;
        const button = form.querySelector('button[type="submit"]');
        setBusy(button, true);
        try {
            const values = new FormData(form);
            currentUser = await api("/api/auth/login", {
                method: "POST",
                body: {
                    role: values.get("role"),
                    username: values.get("username").trim(),
                    password: values.get("password")
                }
            });
            form.reset();
            if (hasRequestedRole) roleSelect.value = requestedRole;
            showDashboard(true);
        } catch (error) {
            notify(error.message, true);
        } finally {
            setBusy(button, false);
        }
    });

    document.querySelector("#staff-logout").addEventListener("click", async () => {
        try {
            await api("/api/auth/logout", { method: "POST" });
            currentUser = null;
            window.clearInterval(pollTimer);
            content.replaceChildren();
            showDashboard();
            notify("Vous êtes déconnecté.");
        } catch (error) {
            notify(error.message, true);
        }
    });

    document.querySelector("#staff-content").addEventListener("click", event => {
        if (event.target.id === "cancel-menu-edit") resetMenuEditor();
    });
    bindDashboardActions();
    await checkSession();
})();
