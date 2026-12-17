let dishes = [];
let siteConfig = {
    restaurantName: "Ruch-RestoDA",
    currency: "EUR",
    address: "18, rue des Orchidées",
    city: "75011 Paris",
    phone: "+33 1 00 00 00 00",
    email: "bonjour@ruch-restoda.example",
    openDays: "Mardi – dimanche · fermé le lundi",
    lunchHours: "12 h – 14 h 30",
    dinnerHours: "19 h – 22 h 30",
    openingYear: "2018",
    rating: "4,8",
    reviewCount: "214",
    heroTagline: "Cuisine française contemporaine",
    heroTitle: "Le goût des belles choses.",
    heroDescription: "Une table chaleureuse, des assiettes de saison et une cuisine raffinée au cœur de Paris.",
    welcomeTitle: "Une maison de goût et de partage.",
    welcomeDescription: "Ruch-RestoDA célèbre une cuisine française contemporaine, inspirée par les saisons et travaillée avec soin."
};
const basket = new Map();
let activeDish = null;
let apiNotice = "";

const categories = [
    { id: "tous", label: "Tout découvrir" },
    { id: "entrees", label: "Entrées" },
    { id: "plats", label: "Plats" },
    { id: "desserts", label: "Desserts" },
    { id: "menus", label: "Menus dégustation" }
];
const rootPath = document.body.dataset.root === "true" ? "" : "../";
const links = {
    home: `${rootPath}index.html`,
    experience: `${rootPath}pages/experience.html`,
    menus: `${rootPath}pages/menus.html`,
    reservation: `${rootPath}pages/reservation.html`,
    staff: `${rootPath}pages/staff.html`
};

function imageUrl(id, width = 900) {
    return `https://images.unsplash.com/${id}?auto=format&fit=crop&w=${width}&q=85`;
}

function siteImage(key, fallbackId, width = 900) {
    return siteConfig[key] || imageUrl(fallbackId, width);
}

function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, character => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        "\"": "&quot;",
        "'": "&#39;"
    })[character]);
}

function formatPrice(priceCents) {
    if (!siteConfig.currency) return "Devise à configurer";
    return new Intl.NumberFormat("fr-FR", {
        style: "currency",
        currency: siteConfig.currency
    }).format(priceCents / 100);
}

function categoryName(category) {
    return categories.find(item => item.id === category)?.label || category;
}

function readSavedBasket() {
    try {
        const saved = JSON.parse(sessionStorage.getItem("ruch-restoda-basket") || "[]");
        return Array.isArray(saved) ? saved : [];
    } catch (error) {
        console.error("Le panier sauvegardé ne peut pas être lu.", error);
        return [];
    }
}

readSavedBasket().forEach(entry => {
    if (!Array.isArray(entry) || entry.length !== 2) return;
    const [id, quantity] = entry;
    if (Number.isSafeInteger(Number(id)) && Number.isSafeInteger(quantity) && quantity > 0 && quantity <= 99) {
        basket.set(Number(id), quantity);
    }
});

function saveBasket() {
    try {
        sessionStorage.setItem("ruch-restoda-basket", JSON.stringify(Array.from(basket.entries())));
    } catch (error) {
        console.error("Le panier ne peut pas être sauvegardé dans cette session.", error);
    }
}

function renderHeader(currentPage) {
    const navItems = [
        ["home", "Accueil"],
        ["experience", "L’expérience"],
        ["menus", "Nos menus"],
        ["reservation", "Réservation"],
        ["staff", "Espace personnel"]
    ];
    const phoneLink = siteConfig.phone.replace(/[^\d+]/g, "");
    return `
        <div class="topbar"><div class="container topbar-inner">
            <div class="topbar-info">
                <a class="topbar-item" href="tel:${escapeHtml(phoneLink)}">${escapeHtml(siteConfig.phone)}</a>
                <span class="topbar-item address">${escapeHtml(siteConfig.address)} · ${escapeHtml(siteConfig.city)}</span>
                <strong class="demo-label">Démo fictive</strong>
            </div>
            <div class="topbar-social"><span>${escapeHtml(siteConfig.openDays)}</span></div>
        </div></div>
        <header class="navbar"><div class="container nav-inner">
            <a class="brand" href="${links.home}" aria-label="${escapeHtml(siteConfig.restaurantName)}, accueil">
                <span class="brand-mark" aria-hidden="true">${escapeHtml(siteConfig.restaurantName.slice(0, 1).toUpperCase())}</span>
                <span class="brand-copy"><strong>${escapeHtml(siteConfig.restaurantName)}</strong><span>Restaurant gastronomique</span></span>
            </a>
            <button class="menu-toggle" type="button" aria-label="Ouvrir le menu de navigation" aria-expanded="false">
                <svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"/></svg>
            </button>
            <nav class="nav-links" aria-label="Navigation principale">
                ${navItems.map(([id, label]) => `<a href="${links[id]}"${id === "staff" ? ' data-staff-entry' : ""}${id === currentPage ? ' aria-current="page"' : ""}>${label}</a>`).join("")}
                <a class="button button-dark" href="${links.reservation}">Réserver une table <span aria-hidden="true">↗</span></a>
            </nav>
        </div></header>
        <dialog class="staff-role-dialog" id="staff-role-dialog" aria-labelledby="staff-role-dialog-title">
            <div class="staff-role-dialog-content">
                <button class="staff-role-dialog-close" type="button" aria-label="Fermer" data-close-staff-dialog>×</button>
                <span class="eyebrow">Espace du personnel</span>
                <h2 id="staff-role-dialog-title">Quel est votre poste ?</h2>
                <p>Choisissez votre espace pour accéder à la connexion.</p>
                <div class="staff-role-options">
                    <a href="${links.staff}?role=server">Serveur / serveuse <span aria-hidden="true">→</span></a>
                    <a href="${links.staff}?role=cashier">Caisse / réception <span aria-hidden="true">→</span></a>
                    <a href="${links.staff}?role=kitchen">Cuisine <span aria-hidden="true">→</span></a>
                </div>
            </div>
        </dialog>`;
}

function renderFooter() {
    const phoneLink = siteConfig.phone.replace(/[^\d+]/g, "");
    return `<footer class="footer"><div class="container">
        <div class="footer-main">
            <div class="footer-intro">
                <a class="brand" href="${links.home}"><span class="brand-mark" aria-hidden="true">${escapeHtml(siteConfig.restaurantName.slice(0, 1).toUpperCase())}</span><span class="brand-copy"><strong>${escapeHtml(siteConfig.restaurantName)}</strong><span>Restaurant gastronomique</span></span></a>
                <p>Une cuisine française contemporaine et une table imaginée pour les beaux moments.</p>
            </div>
            <div><h3>Explorer</h3><div class="footer-list"><a href="${links.home}">Accueil</a><a href="${links.experience}">Notre expérience</a><a href="${links.menus}">Les menus</a><a href="${links.reservation}">Réservation</a></div></div>
                <div><h3>Nous trouver</h3><div class="footer-list"><span>${escapeHtml(siteConfig.address)}</span><span>${escapeHtml(siteConfig.city)}</span><a href="tel:${escapeHtml(phoneLink)}">${escapeHtml(siteConfig.phone)}</a><a href="mailto:${escapeHtml(siteConfig.email)}">${escapeHtml(siteConfig.email)}</a></div></div>
                <div><h3>Horaires</h3><div class="footer-list"><span>${escapeHtml(siteConfig.openDays)}</span><span>Déjeuner · ${escapeHtml(siteConfig.lunchHours)}</span><span>Dîner · ${escapeHtml(siteConfig.dinnerHours)}</span></div></div>
        </div>
        <p class="demo-disclaimer">Site de démonstration : carte, prix, coordonnées, horaires, note et photos fictifs. À remplacer avant toute utilisation réelle.</p>
        <div class="footer-bottom"><span>© ${new Date().getFullYear()} ${escapeHtml(siteConfig.restaurantName)}.</span><span>Create by ISAAC Ruchilin OLivier</span><span><a href="${links.home}">Accueil ↑</a></span></div>
    </div></footer>`;
}

function renderBanner(kicker, title, description, image) {
    return `<section class="page-banner"><img class="page-banner-image" src="${escapeHtml(siteImage("heroImage1", image, 1800))}" alt="" fetchpriority="high"><div class="container">
        <span class="eyebrow">${kicker}</span><h1>${title}</h1><p>${description}</p>
    </div></section>`;
}

function renderDishCard(dish, reveal = true) {
    const category = categoryName(dish.category);
    const image = dish.imageUrl
        ? `<img src="${escapeHtml(dish.imageUrl)}" alt="Photo de ${escapeHtml(dish.name)}" loading="lazy">`
        : `<div class="dish-image-placeholder">Photo à ajouter</div>`;
    return `<article class="dish-card${reveal ? " reveal" : ""}" data-category="${escapeHtml(dish.category)}" data-search="${escapeHtml(`${dish.name} ${dish.description} ${dish.allergens}`.toLocaleLowerCase("fr"))}">
        <div class="dish-image-wrap">${image}<span class="dish-tag">${escapeHtml(category)}</span></div>
        <div class="dish-content"><div class="dish-topline"><h3>${escapeHtml(dish.name)}</h3><span class="dish-price">${formatPrice(dish.priceCents)}</span></div>
            <p>${escapeHtml(dish.description)}</p><div class="dish-bottom"><span class="dish-diet">${dish.ingredients ? `Ingrédients : ${escapeHtml(dish.ingredients)}` : ""}${dish.ingredients && dish.allergens ? " · " : ""}${dish.allergens ? `Allergènes : ${escapeHtml(dish.allergens)}` : "Allergènes à confirmer"}</span>
                <button class="dish-details" type="button" data-dish="${dish.id}">Détails / commander
                    <svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14m-7-7 7 7-7 7"/></svg>
                </button>
            </div>
        </div>
    </article>`;
}

function renderEmptyMenu(message) {
    return `<div class="menu-empty"><strong>Aucune carte publiée</strong>${escapeHtml(message)}</div>`;
}

function renderOrderCart() {
    return `<section class="order-cart" id="order-cart">
        <div class="section-heading"><span class="eyebrow">Votre commande</span><h2>Mon panier</h2><p>Choisissez vos plats, puis précisez si la commande est à emporter ou sur place.</p></div>
        <div id="basket-items" class="basket-items">${renderEmptyMenu("La carte est en cours de configuration.")}</div>
        <div class="basket-total"><span>Total</span><strong id="basket-total">${formatPrice(0)}</strong></div>
        <form class="booking-form customer-order-form" id="customer-order-form">
            <div class="form-field full"><label for="service-mode">Mode de service</label><select id="service-mode" name="serviceMode" required><option value="" selected disabled>Choisir une option</option><option value="dine_in">Sur place</option><option value="takeaway">À emporter</option></select></div>
            <div class="form-field full" id="table-number-field" hidden><label for="table-number">Numéro de table (si vous êtes déjà installé)</label><input id="table-number" name="tableNumber" type="text" maxlength="20" placeholder="Laissez vide si la table n’est pas encore attribuée"></div>
            <div class="form-field"><label for="order-name">Votre nom</label><input id="order-name" name="guestName" type="text" autocomplete="name" required></div>
            <div class="form-field"><label for="order-phone">Téléphone</label><input id="order-phone" name="guestPhone" type="tel" autocomplete="tel" required></div>
            <div class="form-field full"><label for="order-notes">Précisions pour le restaurant (facultatif)</label><textarea id="order-notes" name="notes" rows="3" maxlength="1000"></textarea></div>
            <button class="button button-gold" id="submit-order" type="submit" disabled>Envoyer la commande au serveur <span aria-hidden="true">→</span></button>
            <p class="booking-success" id="order-message" role="status" aria-live="polite"></p>
        </form>
    </section>`;
}

function renderFilters() {
    return `<div class="menu-tools">
        <div class="menu-filters" role="group" aria-label="Filtrer les plats par catégorie">
            ${categories.map((category, index) => `<button class="filter-button${index === 0 ? " active" : ""}" type="button" data-filter="${category.id}" aria-pressed="${index === 0}">${category.label}</button>`).join("")}
        </div>
        <label class="menu-search"><svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/></svg><input type="search" aria-label="Rechercher un plat" placeholder="Rechercher un plat, un ingrédient…"></label>
    </div><p class="menu-results" aria-live="polite"></p>`;
}

function renderHome() {
    const slides = [
        [siteImage("heroImage1", "photo-1414235077428-338989a2e8c0", 2200), "Salle de restaurant gastronomique"],
        [siteImage("heroImage2", "photo-1517248135467-4c7edcad34c4", 2200), "Salle élégante du restaurant"],
        [siteImage("heroImage3", "photo-1559339352-11d035aa65de", 2200), "Assiette gastronomique"]
    ];
    return `<section class="hero" aria-label="Présentation du restaurant">
        ${slides.map(([image, alt], index) => `<div class="hero-slide${index === 0 ? " active" : ""}"><img src="${escapeHtml(image)}" alt="${alt}" ${index === 0 ? 'fetchpriority="high"' : 'loading="lazy"'}></div>`).join("")}
        <div class="container hero-content"><div class="hero-kicker"><span></span> ${escapeHtml(siteConfig.heroTagline)}</div>
            <h1>${escapeHtml(siteConfig.heroTitle)}</h1>
            <p class="hero-copy">${escapeHtml(siteConfig.heroDescription)}</p>
            <div class="hero-actions"><a class="button button-gold" href="${links.menus}">Découvrir nos menus <span aria-hidden="true">→</span></a><a class="button button-outline" href="${links.reservation}">Réserver une table</a></div>
            <div class="hero-rating" aria-label="Note fictive de ${escapeHtml(siteConfig.rating)} sur 5"><span class="stars" aria-hidden="true">★★★★★</span><span><strong>${escapeHtml(siteConfig.rating)} / 5</strong> · ${escapeHtml(siteConfig.reviewCount)} avis fictifs</span></div>
        </div>
        <span class="hero-scroll">${escapeHtml(siteConfig.city)}</span>
        <div class="hero-controls" aria-label="Commandes du diaporama"><button class="hero-arrow" type="button" data-direction="-1" aria-label="Image précédente"><svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="m15 18-6-6 6-6"/></svg></button>
            <div class="hero-dots">${slides.map((slide, index) => `<button class="hero-dot${index === 0 ? " active" : ""}" type="button" aria-label="Afficher l’image ${index + 1}" aria-current="${index === 0}"></button>`).join("")}</div>
            <button class="hero-arrow" type="button" data-direction="1" aria-label="Image suivante"><svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg></button>
        </div>
    </section>
    <section class="welcome" id="maison"><div class="container welcome-grid">
        <div class="welcome-visual reveal">        <img class="welcome-photo" src="${escapeHtml(siteImage("welcomeImage", "photo-1515669097368-22e68427d265", 1000))}" alt="Entrée gastronomique dressée" loading="lazy">
        <img class="welcome-photo-small" src="${escapeHtml(siteImage("welcomeSecondaryImage", "photo-1559339352-11d035aa65de", 600))}" alt="Table dressée au restaurant" loading="lazy">
        <div class="welcome-badge"><div><strong>Depuis</strong><br><span>${escapeHtml(siteConfig.openingYear)}</span></div></div>
        </div>
        <div class="welcome-copy reveal"><span class="eyebrow">Bienvenue chez nous</span><h2>${escapeHtml(siteConfig.welcomeTitle)}</h2>
        <p>${escapeHtml(siteConfig.welcomeDescription)}</p>
        <p>Dans un cadre élégant et convivial, chaque assiette invite à prendre le temps et à savourer l’instant.</p>
        <div class="welcome-signature"><span class="signature">Ruch-RestoDA</span><span class="signature-caption"><strong>La maison</strong><span>Paris, France</span></span></div>
        </div>
    </div></section>
    <section class="experience"><div class="container"><div class="section-heading reveal"><span class="eyebrow">L’esprit de la maison</span><h2>Une expérience à savourer.</h2><p>Du premier accueil au dernier dessert, Ruch-RestoDA imagine chaque détail autour du plaisir de la table.</p></div>
        ${renderExperienceCards()}</div></section>
    <section class="menus-section"><div class="container"><div class="section-heading reveal"><span class="eyebrow">La carte</span><h2>Les créations de la maison.</h2><p>Découvrez nos entrées, plats, desserts et menus dégustation.</p></div>
        <div class="menu-grid" id="featured-menu">${dishes.slice(0, 3).map(dish => renderDishCard(dish)).join("") || renderEmptyMenu("La carte sera affichée dès que la caisse aura ajouté les plats et leurs prix.")}</div>
        <div class="section-heading home-menu-link"><a class="button button-dark" href="${links.menus}">Parcourir toute la carte <span aria-hidden="true">→</span></a></div>
    </div></section>
    <section class="chef-quote"><div class="container reveal"><div class="quote-mark" aria-hidden="true">“</div><blockquote>La cuisine est un voyage qui commence par le plaisir de partager.</blockquote><cite>La philosophie Ruch-RestoDA</cite></div></section>
    <section class="page-cta"><h2>Une table vous attend.</h2><p>Choisissez vos plats ou envoyez votre demande de réservation en quelques instants.</p><a class="button button-gold" href="${links.reservation}">Réserver une table <span aria-hidden="true">→</span></a></section>
    ${renderDishDialog()}`;
}

function renderExperienceCards() {
    const experiences = [
        [siteImage("experienceCuisineImage", "photo-1414235077428-338989a2e8c0"), "Assiette gastronomique de saison", "La cuisine", "La saison dans l’assiette", "Des produits soigneusement choisis, des recettes créatives et un dressage tout en finesse."],
        [siteImage("experienceRoomImage", "photo-1517248135467-4c7edcad34c4"), "Salle élégante d’un restaurant", "Le cadre", "L’élégance conviviale", "Une atmosphère intimiste pour les dîners à deux, les retrouvailles et les grandes occasions."],
        [siteImage("experienceTastingImage", "photo-1476224203421-9ac39bcb3327"), "Menu gastronomique servi à table", "La dégustation", "Un menu en plusieurs temps", "Laissez-vous guider par une sélection de plats pensée pour une expérience complète."]
    ];
    return `<div class="experience-grid">${experiences.map(([image, alt, kicker, title, text]) => `<article class="experience-card reveal"><img src="${escapeHtml(image)}" alt="${alt}" loading="lazy"><div class="experience-card-content"><span>${kicker}</span><h3>${title}</h3><p>${text}</p></div></article>`).join("")}</div>`;
}

function renderMenusPage() {
    return `${renderBanner("La carte Ruch-RestoDA", "À table, selon vos envies.", "Une sélection d’entrées, de plats de saison et de douceurs, à déguster à votre rythme.", "photo-1414235077428-338989a2e8c0")}
        <section class="page-content"><div class="container"><div class="page-intro"><span class="eyebrow">Votre carte</span><h2>La carte de Ruch-RestoDA.</h2><p>Recherchez un plat, filtrez par catégorie et consultez les détails des offres publiées par l’équipe.</p></div>
            ${renderFilters()}<div class="menu-grid" id="menu-grid">${dishes.map(dish => renderDishCard(dish)).join("") || renderEmptyMenu("La carte sera affichée dès que la caisse aura ajouté les plats et leurs prix.")}</div>
            <p class="menu-note">Les prix et compositions présentés sont fictifs. En cas d’allergie, confirmez toujours les ingrédients auprès du personnel.</p>
            ${renderOrderCart()}
        </div></section><section class="page-cta"><h2>Une question sur votre commande ?</h2><p>Notre équipe est disponible au ${escapeHtml(siteConfig.phone)} ou par courriel.</p><a class="button button-gold" href="tel:${escapeHtml(siteConfig.phone.replace(/[^\d+]/g, ""))}">Nous appeler <span aria-hidden="true">→</span></a></section>${renderDishDialog()}`;
}

function renderExperiencePage() {
    return `${renderBanner("L’esprit de la maison", "Le goût du partage et de l’élégance.", "Une parenthèse gastronomique au cœur de Paris, entre cuisine de saison et accueil attentionné.", "photo-1517248135467-4c7edcad34c4")}
        <section class="page-content"><div class="container">
            <div class="experience-story reveal"><img src="${escapeHtml(siteImage("experienceCuisineImage", "photo-1515669097368-22e68427d265", 1000))}" alt="Assiette raffinée préparée par la maison" loading="lazy"><div><span class="eyebrow">Notre cuisine</span><h2>Des produits de saison, une touche de créativité.</h2><p>La carte de Ruch-RestoDA associe les classiques de la cuisine française à des inspirations contemporaines.</p><p>Les assiettes évoluent au fil des saisons et privilégient les saveurs nettes, les textures délicates et les produits du marché.</p></div></div>
            <div class="experience-story reverse reveal"><img src="${escapeHtml(siteImage("experienceRoomImage", "photo-1517248135467-4c7edcad34c4", 1000))}" alt="Salle à manger chaleureuse" loading="lazy"><div><span class="eyebrow">Notre accueil</span><h2>Un cadre pensé pour les beaux moments.</h2><p>Une salle lumineuse, des matières naturelles et un service attentif composent une atmosphère à la fois élégante et décontractée.</p><p>Pour un dîner en tête-à-tête ou un repas entre proches, l’équipe vous accueille au cœur du 11ᵉ arrondissement.</p><a class="button button-dark" href="${links.reservation}">Préparer votre visite <span aria-hidden="true">→</span></a></div></div>
            <div class="section-heading"><span class="eyebrow">Nos façons de vous recevoir</span><h2>À chacun son moment.</h2></div>${renderExperienceCards()}
        </div></section><section class="page-cta"><h2>Découvrez la carte.</h2><p>Parcourez les propositions de la maison et composez votre commande.</p><a class="button button-gold" href="${links.menus}">Découvrir les menus <span aria-hidden="true">→</span></a></section>`;
}

function renderBookingForm() {
    return `<div class="booking-card"><h3>Demande de réservation</h3><p>Envoyez votre demande à l’accueil. L’équipe vous confirmera la réservation.</p>
        <form class="booking-form" id="booking-form">
            <div class="form-field"><label for="guest-name">Votre nom</label><input id="guest-name" name="name" type="text" placeholder="Votre nom" autocomplete="name" required></div>
            <div class="form-field"><label for="guest-phone">Téléphone</label><input id="guest-phone" name="phone" type="tel" placeholder="Votre numéro" autocomplete="tel" required></div>
            <div class="form-field"><label for="booking-date">Date souhaitée</label><input id="booking-date" name="date" type="date" required></div>
            <div class="form-field"><label for="booking-time">Heure souhaitée</label><input id="booking-time" name="time" type="time" required></div>
            <div class="form-field full"><label for="guest-count">Nombre de convives</label><input id="guest-count" name="guests" type="number" min="1" max="100" step="1" required></div>
            <div class="form-field full"><label for="booking-notes">Précisions (facultatif)</label><textarea id="booking-notes" name="notes" rows="3" maxlength="1000"></textarea></div>
            <button class="button button-gold" type="submit">Demander une réservation <span aria-hidden="true">→</span></button><p class="booking-success" role="status" aria-live="polite"></p>
        </form></div>`;
}

function renderReservationPage() {
    const phoneLink = siteConfig.phone.replace(/[^\d+]/g, "");
    return `${renderBanner("Réservation", "Préparez votre visite.", "Choisissez votre date et envoyez une demande directement à notre équipe.", "photo-1414235077428-338989a2e8c0")}
        <section class="page-content"><div class="container booking-layout">
            <div class="visit-copy"><span class="eyebrow">Votre visite en pratique</span><h2>Nous vous accueillons à ${escapeHtml(siteConfig.city)}.</h2><p>Retrouvez-nous au ${escapeHtml(siteConfig.address)}, ${escapeHtml(siteConfig.city)}. Pour toute question, contactez directement la maison.</p>
                <div class="visit-details"><div class="visit-detail"><span class="visit-icon"><svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/></svg></span><div><strong>Adresse</strong><span>${escapeHtml(siteConfig.address)}<br>${escapeHtml(siteConfig.city)}</span></div></div>
                    <div class="visit-detail"><span class="visit-icon"><svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M22 16.92v3a2 2 0 0 1-2.18 2A19.8 19.8 0 0 1 11.19 18a19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.09 3.18 2 2 0 0 1 4.08 1h3a2 2 0 0 1 2 1.72c.12.96.36 1.9.7 2.8a2 2 0 0 1-.45 2.11L8.06 8.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.9.34 1.84.58 2.8.7A2 2 0 0 1 22 16.92z"/></svg></span><div><strong>Contact</strong><span><a href="tel:${escapeHtml(phoneLink)}">${escapeHtml(siteConfig.phone)}</a><br><a href="mailto:${escapeHtml(siteConfig.email)}">${escapeHtml(siteConfig.email)}</a></span></div></div></div>
                <div class="hours"><div class="hours-row"><span>Ouverture</span><strong>${escapeHtml(siteConfig.openDays)}</strong></div><div class="hours-row"><span>Déjeuner</span><strong>${escapeHtml(siteConfig.lunchHours)}</strong></div><div class="hours-row"><span>Dîner</span><strong>${escapeHtml(siteConfig.dinnerHours)}</strong></div></div>
            </div>${renderBookingForm()}
        </div></section>`;
}

function renderDishDialog() {
    return `<dialog class="dish-dialog" id="dish-dialog" aria-labelledby="dialog-title">
        <div class="dialog-image"><img id="dialog-image" src="" alt=""><button class="dialog-close" type="button" aria-label="Fermer les détails"><svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="m18 6-12 12M6 6l12 12"/></svg></button></div>
        <div class="dialog-content"><span class="eyebrow" id="dialog-category"></span><h2 id="dialog-title"></h2><p class="dialog-description" id="dialog-description"></p><p class="dialog-description" id="dialog-ingredients"></p>
            <div class="dialog-meta"><span id="dialog-allergens"></span><strong id="dialog-price"></strong></div>
            <div class="dialog-order"><label for="dialog-quantity">Quantité</label><input id="dialog-quantity" type="number" min="1" max="99" value="1"><button class="button button-gold" id="add-to-basket" type="button">Ajouter à ma commande</button></div>
            <p class="dialog-cart-message" id="dialog-cart-message" role="status" aria-live="polite"></p>
            <a class="button button-dark dialog-cart-link" href="${links.menus}#order-cart">Voir mon panier</a>
        </div>
    </dialog>`;
}

function renderStaffPage() {
    return `<section class="staff-page"><div class="container">
        <div class="staff-page-heading"><span class="eyebrow">Ruch-RestoDA · équipe</span><h1>Espace du personnel</h1><p>Connectez-vous avec les identifiants fournis par la direction. Choisissez votre poste pour accéder aux outils adaptés.</p></div>
        <p class="staff-message" id="staff-message" role="status" aria-live="polite"></p>
        <section class="staff-login-card" id="staff-login">
            <h2>Connexion professionnelle</h2>
            <p class="staff-login-role" id="staff-login-role" hidden></p>
            <form class="staff-login-form" id="staff-login-form">
                <div class="form-field" id="staff-role-field"><label for="staff-role">Votre poste</label><select id="staff-role" name="role" required><option value="" selected disabled>Choisir un poste</option><option value="server">Serveur / serveuse</option><option value="cashier">Caisse / réception</option><option value="kitchen">Cuisine</option></select></div>
                <div class="form-field"><label for="staff-username">Identifiant</label><input id="staff-username" name="username" autocomplete="username" required></div>
                <div class="form-field"><label for="staff-password">Mot de passe</label><input id="staff-password" name="password" type="password" autocomplete="current-password" required></div>
                <button class="button button-gold" type="submit">Se connecter <span aria-hidden="true">→</span></button>
            </form>
        </section>
        <section class="staff-dashboard" id="staff-dashboard" hidden>
            <div class="staff-dashboard-heading"><div><span class="eyebrow" id="staff-role-label"></span><h2 id="staff-user-label"></h2></div><button class="button button-outline staff-logout" type="button" id="staff-logout">Déconnexion</button></div>
            <div class="staff-dashboard-content" id="staff-content"></div>
        </section>
    </div></section><div id="print-area" aria-hidden="true"></div>`;
}

const pageTemplates = {
    home: renderHome,
    experience: renderExperiencePage,
    menus: renderMenusPage,
    reservation: renderReservationPage,
    staff: renderStaffPage
};
const page = document.body.dataset.page;

async function apiRequest(path, options = {}) {
    const headers = { Accept: "application/json" };
    if (options.body !== undefined) headers["Content-Type"] = "application/json";
    const response = await fetch(path, {
        method: options.method || "GET",
        headers,
        credentials: "same-origin",
        body: options.body === undefined ? undefined : JSON.stringify(options.body)
    });
    let payload;
    try {
        payload = await response.json();
    } catch (error) {
        throw new Error(`Réponse illisible du serveur (${response.status}).`);
    }
    if (!response.ok) {
        const error = new Error(payload.error || `Erreur serveur (${response.status}).`);
        error.status = response.status;
        throw error;
    }
    return payload;
}

window.restaurantApi = apiRequest;
window.restaurantFormatPrice = formatPrice;
window.restaurantCategoryName = categoryName;
window.restaurantReady = initializePage();

async function initializePage() {
    if (!pageTemplates[page]) throw new Error(`Page non reconnue : ${page}`);
    try {
        const [config, menu] = await Promise.all([apiRequest("/api/config"), apiRequest("/api/menu")]);
        siteConfig = config;
        window.restaurantCurrency = config.currency;
        dishes = menu;
        for (const id of basket.keys()) {
            if (!dishes.some(dish => dish.id === id)) basket.delete(id);
        }
        saveBasket();
    } catch (error) {
        apiNotice = `Les données du restaurant n’ont pas pu être chargées : ${error.message}`;
        console.error("Chargement de la carte impossible.", error);
    }
    document.title = `${page === "home" ? siteConfig.restaurantName : `${page === "menus" ? "Carte et menus" : page === "reservation" ? "Réservation" : page === "staff" ? "Espace du personnel" : "Notre établissement"} — ${siteConfig.restaurantName}`}`;
    document.querySelector("#site-header").innerHTML = renderHeader(page);
    document.querySelector("#page-content").innerHTML = pageTemplates[page]();
    document.querySelector("#site-footer").innerHTML = renderFooter();
    if (apiNotice) {
        const notice = document.createElement("p");
        notice.className = "api-notice";
        notice.setAttribute("role", "alert");
        notice.textContent = apiNotice;
        document.querySelector("#page-content").prepend(notice);
    }
    bindNavigation();
    bindSlideshow();
    bindMenu();
    bindReservation();
    bindBasket();
    bindRevealAnimations();
}

function bindNavigation() {
    const navToggle = document.querySelector(".menu-toggle");
    const nav = document.querySelector(".nav-links");
    const roleDialog = document.querySelector("#staff-role-dialog");
    const closeRoleDialog = onClosed => {
        if (!roleDialog.open || roleDialog.classList.contains("is-closing")) return;
        roleDialog.classList.add("is-closing");
        roleDialog.addEventListener("animationend", event => {
            if (event.target !== roleDialog) return;
            roleDialog.classList.remove("is-closing");
            roleDialog.close();
            if (onClosed) onClosed();
        }, { once: true });
    };
    navToggle.addEventListener("click", () => {
        const open = nav.classList.toggle("open");
        navToggle.setAttribute("aria-expanded", String(open));
        navToggle.setAttribute("aria-label", open ? "Fermer le menu de navigation" : "Ouvrir le menu de navigation");
    });
    nav.querySelector("[data-staff-entry]").addEventListener("click", event => {
        event.preventDefault();
        roleDialog.showModal();
    });
    roleDialog.querySelector("[data-close-staff-dialog]").addEventListener("click", () => closeRoleDialog());
    roleDialog.addEventListener("click", event => {
        if (event.target === roleDialog) closeRoleDialog();
    });
    roleDialog.addEventListener("cancel", event => {
        event.preventDefault();
        closeRoleDialog();
    });
    roleDialog.querySelectorAll(".staff-role-options a").forEach(link => link.addEventListener("click", event => {
        event.preventDefault();
        const destination = link.href;
        closeRoleDialog(() => window.location.assign(destination));
    }));
    nav.querySelectorAll("a").forEach(link => link.addEventListener("click", () => {
        nav.classList.remove("open");
        navToggle.setAttribute("aria-expanded", "false");
    }));
}

function bindSlideshow() {
    const slides = Array.from(document.querySelectorAll(".hero-slide"));
    const dots = Array.from(document.querySelectorAll(".hero-dot"));
    if (!slides.length) return;
    let activeSlide = 0;
    let slideTimer;
    const showSlide = index => {
        activeSlide = (index + slides.length) % slides.length;
        slides.forEach((slide, i) => slide.classList.toggle("active", i === activeSlide));
        dots.forEach((dot, i) => {
            dot.classList.toggle("active", i === activeSlide);
            dot.setAttribute("aria-current", String(i === activeSlide));
        });
    };
    const restartSlideshow = () => {
        window.clearInterval(slideTimer);
        slideTimer = window.setInterval(() => showSlide(activeSlide + 1), 6000);
    };
    document.querySelectorAll(".hero-arrow").forEach(button => button.addEventListener("click", () => {
        showSlide(activeSlide + Number(button.dataset.direction));
        restartSlideshow();
    }));
    dots.forEach((dot, index) => dot.addEventListener("click", () => {
        showSlide(index);
        restartSlideshow();
    }));
    restartSlideshow();
}

function bindMenu() {
    let activeCategory = "tous";
    let searchTerm = "";
    const updateMenuResults = () => {
        const grid = document.querySelector("#menu-grid");
        const resultLabel = document.querySelector(".menu-results");
        if (!grid || !resultLabel) return;
        const cards = Array.from(grid.querySelectorAll(".dish-card"));
        const visibleCards = cards.filter(card => {
            const visible = (activeCategory === "tous" || card.dataset.category === activeCategory) &&
                card.dataset.search.includes(searchTerm);
            card.classList.toggle("is-hidden", !visible);
            return visible;
        });
        resultLabel.textContent = `${visibleCards.length} ${visibleCards.length > 1 ? "résultats" : "résultat"}`;
        let emptyState = grid.querySelector(".menu-empty");
        if (!visibleCards.length && !emptyState) {
            emptyState = document.createElement("div");
            emptyState.className = "menu-empty";
            emptyState.innerHTML = "<strong>Aucun plat trouvé</strong>Essayez un autre mot-clé ou choisissez une autre catégorie.";
            grid.appendChild(emptyState);
        } else if (visibleCards.length && emptyState) {
            emptyState.remove();
        }
    };
    document.querySelectorAll(".filter-button").forEach(button => button.addEventListener("click", () => {
        activeCategory = button.dataset.filter;
        document.querySelectorAll(".filter-button").forEach(filter => {
            const selected = filter === button;
            filter.classList.toggle("active", selected);
            filter.setAttribute("aria-pressed", String(selected));
        });
        updateMenuResults();
    }));
    const searchInput = document.querySelector(".menu-search input");
    if (searchInput) {
        searchInput.addEventListener("input", () => {
            searchTerm = searchInput.value.trim().toLocaleLowerCase("fr");
            updateMenuResults();
        });
    }
    updateMenuResults();
    bindDishDialog();
}

function bindDishDialog() {
    const dishDialog = document.querySelector("#dish-dialog");
    if (!dishDialog) return;
    document.addEventListener("click", event => {
        const button = event.target.closest("[data-dish]");
        if (!button) return;
        const dish = dishes.find(item => item.id === Number(button.dataset.dish));
        if (!dish) return;
        activeDish = dish;
        const image = document.querySelector("#dialog-image");
        image.hidden = !dish.imageUrl;
        image.src = dish.imageUrl || "";
        image.alt = dish.imageUrl ? `Photo de ${dish.name}` : "";
        document.querySelector("#dialog-category").textContent = categoryName(dish.category);
        document.querySelector("#dialog-title").textContent = dish.name;
        document.querySelector("#dialog-description").textContent = dish.description;
        const ingredients = document.querySelector("#dialog-ingredients");
        ingredients.textContent = dish.ingredients ? `Ingrédients : ${dish.ingredients}` : "";
        ingredients.hidden = !dish.ingredients;
        document.querySelector("#dialog-price").textContent = formatPrice(dish.priceCents);
        document.querySelector("#dialog-allergens").textContent = dish.allergens ? `Allergènes : ${dish.allergens}` : "Allergènes à confirmer auprès du personnel";
        document.querySelector("#dialog-quantity").value = "1";
        document.querySelector("#dialog-cart-message").textContent = "";
        dishDialog.showModal();
    });
    document.querySelector(".dialog-close").addEventListener("click", () => dishDialog.close());
    dishDialog.addEventListener("click", event => {
        if (event.target === dishDialog) dishDialog.close();
    });
    document.querySelector("#add-to-basket").addEventListener("click", () => {
        if (!activeDish) return;
        const quantity = Number(document.querySelector("#dialog-quantity").value);
        if (!Number.isSafeInteger(quantity) || quantity < 1 || quantity > 99) {
            document.querySelector("#dialog-cart-message").textContent = "Choisissez une quantité entre 1 et 99.";
            return;
        }
        try {
            addToBasket(activeDish.id, quantity);
            document.querySelector("#dialog-cart-message").textContent = `${activeDish.name} ajouté à votre commande.`;
            const cart = document.querySelector("#order-cart");
            if (cart) {
                dishDialog.close();
                cart.scrollIntoView({ behavior: "smooth", block: "start" });
            }
        } catch (error) {
            document.querySelector("#dialog-cart-message").textContent = error.message;
        }
    });
}

function addToBasket(id, quantity) {
    const nextQuantity = (basket.get(id) || 0) + quantity;
    if (nextQuantity > 99) throw new Error("La quantité maximale par plat est de 99.");
    basket.set(id, nextQuantity);
    saveBasket();
    renderBasket();
}

function renderBasket() {
    const itemsContainer = document.querySelector("#basket-items");
    if (!itemsContainer) return;
    const items = dishes.filter(dish => basket.has(dish.id));
    if (!items.length) {
        itemsContainer.innerHTML = `<p class="basket-empty">Votre panier est vide. Choisissez un plat dans la carte ci-dessus.</p>`;
    } else {
        itemsContainer.innerHTML = items.map(dish => `<article class="basket-item">
            <div class="basket-item-details"><strong>${escapeHtml(dish.name)}</strong><span>${formatPrice(dish.priceCents)} l’unité</span></div>
            <div class="basket-quantity"><button type="button" data-basket-change="-1" data-id="${dish.id}" aria-label="Retirer une portion de ${escapeHtml(dish.name)}">−</button><span>${basket.get(dish.id)}</span><button type="button" data-basket-change="1" data-id="${dish.id}" aria-label="Ajouter une portion de ${escapeHtml(dish.name)}">+</button></div>
            <button type="button" class="basket-remove" data-basket-remove="${dish.id}">Retirer</button>
        </article>`).join("");
    }
    const total = items.reduce((sum, dish) => sum + dish.priceCents * basket.get(dish.id), 0);
    document.querySelector("#basket-total").textContent = formatPrice(total);
    document.querySelector("#submit-order").disabled = items.length === 0;
}

function bindBasket() {
    const form = document.querySelector("#customer-order-form");
    if (!form) return;
    renderBasket();
    const tableField = document.querySelector("#table-number-field");
    document.querySelector("#service-mode").addEventListener("change", event => {
        tableField.hidden = event.target.value !== "dine_in";
        if (event.target.value !== "dine_in") document.querySelector("#table-number").value = "";
    });
    document.querySelector("#basket-items").addEventListener("click", event => {
        const changeButton = event.target.closest("[data-basket-change]");
        const removeButton = event.target.closest("[data-basket-remove]");
        if (changeButton) {
            const id = Number(changeButton.dataset.id);
            const quantity = basket.get(id) + Number(changeButton.dataset.basketChange);
            if (quantity < 1) basket.delete(id);
            else if (quantity <= 99) basket.set(id, quantity);
            saveBasket();
            renderBasket();
        } else if (removeButton) {
            basket.delete(Number(removeButton.dataset.basketRemove));
            saveBasket();
            renderBasket();
        }
    });
    form.addEventListener("submit", async event => {
        event.preventDefault();
        if (!form.reportValidity() || !basket.size) return;
        const button = document.querySelector("#submit-order");
        const message = document.querySelector("#order-message");
        button.disabled = true;
        message.classList.remove("visible", "error");
        try {
            const data = new FormData(form);
            const order = await apiRequest("/api/orders", {
                method: "POST",
                body: {
                    serviceMode: data.get("serviceMode"),
                    tableNumber: data.get("tableNumber"),
                    guestName: data.get("guestName").trim(),
                    guestPhone: data.get("guestPhone").trim(),
                    notes: data.get("notes").trim(),
                    items: Array.from(basket, ([menuItemId, quantity]) => ({ menuItemId, quantity }))
                }
            });
            basket.clear();
            saveBasket();
            renderBasket();
            message.textContent = `Demande de commande n°${order.id} envoyée. Elle sera confirmée par le serveur.`;
            message.classList.add("visible");
        } catch (error) {
            message.textContent = error.message;
            message.classList.add("visible", "error");
        } finally {
            button.disabled = basket.size === 0;
        }
    });
}

function bindReservation() {
    const form = document.querySelector("#booking-form");
    if (!form) return;
    const dateInput = document.querySelector("#booking-date");
    const now = new Date();
    dateInput.min = new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
    form.addEventListener("submit", async event => {
        event.preventDefault();
        if (!form.reportValidity()) return;
        const values = new FormData(form);
        const message = form.querySelector(".booking-success");
        message.classList.remove("visible", "error");
        try {
            const reservation = await apiRequest("/api/reservations", {
                method: "POST",
                body: {
                    guestName: values.get("name").trim(),
                    guestPhone: values.get("phone").trim(),
                    date: values.get("date"),
                    time: values.get("time"),
                    guests: Number(values.get("guests")),
                    notes: values.get("notes").trim()
                }
            });
            message.textContent = `Demande n°${reservation.id} envoyée à la réception. L’équipe vous confirmera la réservation.`;
            form.reset();
        } catch (error) {
            message.textContent = error.message;
            message.classList.add("error");
        }
        message.classList.add("visible");
    });
}

function bindRevealAnimations() {
    if ("IntersectionObserver" in window) {
        const observer = new IntersectionObserver(entries => {
            entries.forEach(entry => {
                if (entry.isIntersecting) {
                    entry.target.classList.add("is-visible");
                    observer.unobserve(entry.target);
                }
            });
        }, { threshold: 0.12 });
        document.querySelectorAll(".reveal").forEach(element => observer.observe(element));
    } else {
        document.querySelectorAll(".reveal").forEach(element => element.classList.add("is-visible"));
    }
}
