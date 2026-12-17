<?php
declare(strict_types=1);

const SESSION_COOKIE = 'ruch_restoda_session';
const SESSION_LIFETIME_SECONDS = 28800;
const MAX_BODY_BYTES = 65536;
const MAX_IMAGE_BYTES = 8388608;
const MENU_CATEGORIES = ['entrees', 'plats', 'desserts', 'menus'];

final class HttpError extends RuntimeException
{
    public function __construct(public readonly int $status, string $message)
    {
        parent::__construct($message);
    }
}

function app_load_env_file(): void
{
    $file = __DIR__ . DIRECTORY_SEPARATOR . '.env';
    if (!is_file($file)) {
        return;
    }

    foreach (file($file, FILE_IGNORE_NEW_LINES) ?: [] as $line) {
        if (!preg_match('/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/', $line, $matches)) {
            continue;
        }
        $name = $matches[1];
        if (getenv($name) !== false) {
            continue;
        }
        $value = preg_replace('/^(["\'])(.*)\1$/', '$2', $matches[2]);
        putenv($name . '=' . $value);
        $_ENV[$name] = $value;
    }
}

function app_env(string $name, ?string $default = null): ?string
{
    $value = getenv($name);
    return $value === false ? $default : $value;
}

function app_read_config(): array
{
    $required = [
        'CURRENCY',
        'SESSION_SECRET',
        'WAITER_USERNAME',
        'WAITER_PASSWORD',
        'CASHIER_USERNAME',
        'CASHIER_PASSWORD',
        'KITCHEN_USERNAME',
        'KITCHEN_PASSWORD',
    ];
    $missing = array_values(array_filter(
        $required,
        static fn(string $key): bool => trim((string) app_env($key, '')) === ''
    ));
    if ($missing !== []) {
        throw new RuntimeException('.env doit renseigner : ' . implode(', ', $missing));
    }

    $currency = (string) app_env('CURRENCY');
    if (!preg_match('/^[A-Z]{3}$/', $currency)) {
        throw new RuntimeException('CURRENCY doit contenir un code monétaire ISO à trois lettres.');
    }
    $sessionSecret = (string) app_env('SESSION_SECRET');
    if (strlen($sessionSecret) < 32) {
        throw new RuntimeException('SESSION_SECRET doit contenir au moins 32 octets aléatoires.');
    }

    $accounts = [
        ['username' => (string) app_env('WAITER_USERNAME'), 'password' => (string) app_env('WAITER_PASSWORD'), 'role' => 'server'],
        ['username' => (string) app_env('CASHIER_USERNAME'), 'password' => (string) app_env('CASHIER_PASSWORD'), 'role' => 'cashier'],
        ['username' => (string) app_env('KITCHEN_USERNAME'), 'password' => (string) app_env('KITCHEN_PASSWORD'), 'role' => 'kitchen'],
    ];
    if (count(array_unique(array_column($accounts, 'username'))) !== count($accounts)) {
        throw new RuntimeException('Chaque compte du personnel doit avoir un identifiant différent.');
    }

    return [
        'accounts' => $accounts,
        'currency' => $currency,
        'databasePath' => app_env('DATABASE_PATH', __DIR__ . DIRECTORY_SEPARATOR . 'data' . DIRECTORY_SEPARATOR . 'restaurant.sqlite'),
        'restaurantName' => trim((string) app_env('RESTAURANT_NAME', 'Ruch-RestoDA')),
        'address' => trim((string) app_env('RESTAURANT_ADDRESS', '18, rue des Orchidées')),
        'city' => trim((string) app_env('RESTAURANT_CITY', '75011 Paris')),
        'phone' => trim((string) app_env('RESTAURANT_PHONE', '+33 1 00 00 00 00')),
        'email' => trim((string) app_env('RESTAURANT_EMAIL', 'bonjour@ruch-restoda.example')),
        'openDays' => trim((string) app_env('RESTAURANT_OPEN_DAYS', 'Mardi – dimanche · fermé le lundi')),
        'lunchHours' => trim((string) app_env('RESTAURANT_LUNCH_HOURS', '12 h – 14 h 30')),
        'dinnerHours' => trim((string) app_env('RESTAURANT_DINNER_HOURS', '19 h – 22 h 30')),
        'openingYear' => trim((string) app_env('RESTAURANT_OPENING_YEAR', '2018')),
        'rating' => trim((string) app_env('RESTAURANT_RATING', '4,8')),
        'reviewCount' => trim((string) app_env('RESTAURANT_REVIEW_COUNT', '214')),
        'sessionSecret' => $sessionSecret,
    ];
}

function app_demo_menu(): array
{
    return [
        ['entrees', 'Velouté de patate douce rôtie', 'Crème de coco, gingembre frais et graines de courge torréfiées.', 1250, 'Fruits à coque (coco)', 'https://images.unsplash.com/photo-1547592180-85f173990554?auto=format&fit=crop&w=900&q=85'],
        ['entrees', 'Raviole de homard', 'Bisque safranée, herbes fraîches et huile de citron.', 1850, 'Crustacés, gluten, œufs', 'https://images.unsplash.com/photo-1515669097368-22e68427d265?auto=format&fit=crop&w=900&q=85'],
        ['entrees', 'Betteraves en textures', 'Chèvre frais, noisettes caramélisées et vinaigrette aux agrumes.', 1450, 'Lait, fruits à coque', 'https://images.unsplash.com/photo-1512621776951-a57141f2eefd?auto=format&fit=crop&w=900&q=85'],
        ['plats', 'Volaille fermière aux morilles', 'Jus crémé, purée de pommes de terre et légumes du marché.', 2950, 'Lait', 'https://images.unsplash.com/photo-1544025162-d76694265947?auto=format&fit=crop&w=900&q=85'],
        ['plats', 'Filet de bar rôti', 'Beurre blanc aux agrumes, fenouil braisé et pommes grenailles.', 3200, 'Poisson, lait', 'https://images.unsplash.com/photo-1519708227418-c8fd9a32b7a2?auto=format&fit=crop&w=900&q=85'],
        ['plats', 'Risotto des sous-bois', 'Riz arborio, champignons de saison et copeaux de parmesan.', 2450, 'Lait', 'https://images.unsplash.com/photo-1476224203421-9ac39bcb3327?auto=format&fit=crop&w=900&q=85'],
        ['desserts', 'Fondant au chocolat noir', 'Cœur coulant, crème anglaise à la vanille et éclats de cacao.', 1150, 'Gluten, œufs, lait', 'https://images.unsplash.com/photo-1551024506-0bccd828d307?auto=format&fit=crop&w=900&q=85'],
        ['desserts', 'Tartelette au citron', 'Crème citron, meringue légère et sablé pur beurre.', 1050, 'Gluten, œufs, lait', 'https://images.unsplash.com/photo-1488477181946-6428a0291777?auto=format&fit=crop&w=900&q=85'],
        ['desserts', 'Pavlova aux fruits rouges', 'Meringue croustillante, crème fouettée et fruits frais.', 1200, 'Œufs, lait', 'https://images.unsplash.com/photo-1488477181946-6428a0291777?auto=format&fit=crop&w=900&q=85'],
        ['menus', 'Menu Découverte', 'Trois services : une entrée, un plat et un dessert choisis parmi la sélection du moment.', 4900, 'Allergènes variables selon les plats', 'https://images.unsplash.com/photo-1414235077428-338989a2e8c0?auto=format&fit=crop&w=900&q=85'],
        ['menus', 'Menu Signature', 'Cinq services imaginés autour des produits et des inspirations de la maison.', 7900, 'Allergènes variables selon les plats', 'https://images.unsplash.com/photo-1559339352-11d035aa65de?auto=format&fit=crop&w=900&q=85'],
    ];
}

function app_database(array $config): PDO
{
    if (!in_array('sqlite', PDO::getAvailableDrivers(), true)) {
        throw new RuntimeException('Le pilote PDO SQLite est requis (extension pdo_sqlite).');
    }

    $databasePath = (string) $config['databasePath'];
    if (!str_starts_with($databasePath, DIRECTORY_SEPARATOR) && !preg_match('/^[A-Za-z]:[\\\\\/]/', $databasePath)) {
        $databasePath = __DIR__ . DIRECTORY_SEPARATOR . $databasePath;
    }
    $directory = dirname($databasePath);
    if (!is_dir($directory) && !mkdir($directory, 0770, true) && !is_dir($directory)) {
        throw new RuntimeException('Impossible de créer le dossier de la base de données.');
    }

    $database = new PDO('sqlite:' . $databasePath, null, null, [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_TIMEOUT => 5,
    ]);
    $database->exec('PRAGMA foreign_keys = ON');
    $database->exec('PRAGMA busy_timeout = 5000');
    app_create_schema($database);
    app_seed_demo_menu($database);
    return $database;
}

function app_create_schema(PDO $database): void
{
    $database->exec(<<<'SQL'
        PRAGMA journal_mode = WAL;

        CREATE TABLE IF NOT EXISTS menu_items (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            category TEXT NOT NULL CHECK (category IN ('entrees', 'plats', 'desserts', 'menus')),
            name TEXT NOT NULL,
            description TEXT NOT NULL,
            ingredients TEXT NOT NULL DEFAULT '',
            price_cents INTEGER NOT NULL CHECK (price_cents > 0),
            allergens TEXT NOT NULL DEFAULT '',
            image_url TEXT NOT NULL DEFAULT '',
            available INTEGER NOT NULL DEFAULT 1 CHECK (available IN (0, 1)),
            created_at TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS orders (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            service_mode TEXT NOT NULL CHECK (service_mode IN ('dine_in', 'takeaway')),
            table_number TEXT,
            guest_name TEXT NOT NULL,
            guest_phone TEXT NOT NULL,
            notes TEXT NOT NULL DEFAULT '',
            source TEXT NOT NULL CHECK (source IN ('customer', 'server')),
            created_by TEXT,
            status TEXT NOT NULL CHECK (status IN ('pending_validation', 'accepted', 'preparing', 'ready', 'rejected')),
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS order_items (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            order_id INTEGER NOT NULL REFERENCES orders(id),
            menu_item_id INTEGER,
            name_snapshot TEXT NOT NULL,
            price_snapshot_cents INTEGER NOT NULL CHECK (price_snapshot_cents > 0),
            quantity INTEGER NOT NULL CHECK (quantity > 0),
            allergens_snapshot TEXT NOT NULL DEFAULT ''
        );
        CREATE TABLE IF NOT EXISTS reservations (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            guest_name TEXT NOT NULL,
            guest_phone TEXT NOT NULL,
            reservation_date TEXT NOT NULL,
            reservation_time TEXT NOT NULL,
            guest_count INTEGER NOT NULL CHECK (guest_count > 0),
            notes TEXT NOT NULL DEFAULT '',
            status TEXT NOT NULL CHECK (status IN ('pending', 'confirmed', 'cancelled')),
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS invoices (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            invoice_number TEXT NOT NULL UNIQUE,
            order_id INTEGER NOT NULL UNIQUE REFERENCES orders(id),
            total_cents INTEGER NOT NULL CHECK (total_cents > 0),
            status TEXT NOT NULL CHECK (status IN ('issued', 'paid')),
            issued_at TEXT NOT NULL,
            paid_at TEXT
        );
        CREATE TABLE IF NOT EXISTS staff_sessions (
            token_hash TEXT PRIMARY KEY,
            username TEXT NOT NULL,
            role TEXT NOT NULL CHECK (role IN ('server', 'cashier', 'kitchen')),
            expires_at INTEGER NOT NULL
        );
        CREATE TABLE IF NOT EXISTS login_attempts (
            address TEXT PRIMARY KEY,
            attempts INTEGER NOT NULL,
            reset_at INTEGER NOT NULL
        );
        CREATE TABLE IF NOT EXISTS site_settings (
            id INTEGER PRIMARY KEY CHECK (id = 1),
            settings_json TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS idx_orders_status_created ON orders(status, created_at);
        CREATE INDEX IF NOT EXISTS idx_reservations_date_status ON reservations(reservation_date, status);
        CREATE INDEX IF NOT EXISTS idx_sessions_expiration ON staff_sessions(expires_at);
    SQL);

    $menuColumns = array_column($database->query('PRAGMA table_info(menu_items)')->fetchAll(), 'name');
    if (!in_array('ingredients', $menuColumns, true)) {
        $database->exec("ALTER TABLE menu_items ADD COLUMN ingredients TEXT NOT NULL DEFAULT ''");
    }
}

function app_seed_demo_menu(PDO $database): void
{
    $database->exec('BEGIN IMMEDIATE');
    try {
        $count = (int) $database->query('SELECT COUNT(*) FROM menu_items')->fetchColumn();
        if ($count === 0) {
            $insert = $database->prepare(
                'INSERT INTO menu_items (category, name, description, price_cents, allergens, image_url, available, created_at)
                 VALUES (?, ?, ?, ?, ?, ?, 1, ?)'
            );
            $createdAt = gmdate('Y-m-d\TH:i:s\Z');
            foreach (app_demo_menu() as $item) {
                $insert->execute([...$item, $createdAt]);
            }
        }
        $database->commit();
    } catch (Throwable $error) {
        if ($database->inTransaction()) {
            $database->rollBack();
        }
        throw $error;
    }
}

function app_require_text(mixed $value, string $label, int $maxLength = 500): string
{
    if (!is_string($value) || trim($value) === '' || strlen(trim($value)) > $maxLength) {
        throw new HttpError(400, $label . ' est obligatoire et ne peut pas dépasser ' . $maxLength . ' caractères.');
    }
    return trim($value);
}

function app_optional_text(mixed $value, string $label, int $maxLength = 500): string
{
    if ($value === null || $value === '') {
        return '';
    }
    return app_require_text($value, $label, $maxLength);
}

function app_parse_id(string $value, string $label): int
{
    $id = filter_var($value, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]);
    if ($id === false) {
        throw new HttpError(400, $label . ' invalide.');
    }
    return $id;
}

function app_integer(mixed $value, string $label, int $min, int $max): int
{
    if (!is_int($value) && !(is_string($value) && preg_match('/^-?\d+$/', $value))) {
        throw new HttpError(400, $label . ' invalide.');
    }
    $number = filter_var($value, FILTER_VALIDATE_INT);
    if ($number === false || $number < $min || $number > $max) {
        throw new HttpError(400, $label . ' invalide.');
    }
    return $number;
}

function app_json_to_array(mixed $value): mixed
{
    if ($value instanceof stdClass) {
        $value = get_object_vars($value);
    }
    if (is_array($value)) {
        foreach ($value as $key => $child) {
            $value[$key] = app_json_to_array($child);
        }
    }
    return $value;
}

function app_read_json(): array
{
    $contentLength = filter_var($_SERVER['CONTENT_LENGTH'] ?? null, FILTER_VALIDATE_INT);
    if ($contentLength !== false && $contentLength > MAX_BODY_BYTES) {
        throw new HttpError(413, 'La requête est trop volumineuse.');
    }
    $stream = fopen('php://input', 'rb');
    if ($stream === false) {
        throw new RuntimeException('Impossible de lire le corps de la requête.');
    }
    $body = stream_get_contents($stream, MAX_BODY_BYTES + 1);
    fclose($stream);
    if ($body === false || strlen($body) > MAX_BODY_BYTES) {
        throw new HttpError(413, 'La requête est trop volumineuse.');
    }
    try {
        $decoded = json_decode($body, false, 512, JSON_THROW_ON_ERROR);
    } catch (JsonException) {
        throw new HttpError(400, 'Le corps de la requête doit être un JSON valide.');
    }
    if (!$decoded instanceof stdClass) {
        throw new HttpError(400, 'Le corps de la requête doit être un objet JSON.');
    }
    return app_json_to_array($decoded);
}

function app_json_response(int $status, array $value, array $headers = []): void
{
    http_response_code($status);
    header('Cache-Control: no-store');
    header('Content-Type: application/json; charset=utf-8');
    header('X-Content-Type-Options: nosniff');
    foreach ($headers as $name => $headerValue) {
        header($name . ': ' . $headerValue, true);
    }
    echo json_encode($value, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_INVALID_UTF8_SUBSTITUTE);
}

function app_validate_origin(): void
{
    $origin = $_SERVER['HTTP_ORIGIN'] ?? '';
    if ($origin === '') {
        return;
    }
    $originParts = parse_url($origin);
    $requestHost = $_SERVER['HTTP_HOST'] ?? '';
    $hostParts = parse_url('//' . $requestHost);
    $requestScheme = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') ? 'https' : 'http';
    if (!is_array($originParts) || !isset($originParts['scheme'], $originParts['host']) || !is_array($hostParts)) {
        throw new HttpError(403, 'Origine de requête non autorisée.');
    }
    $originPort = $originParts['port'] ?? (strtolower($originParts['scheme']) === 'https' ? 443 : 80);
    $requestPort = $hostParts['port'] ?? ($requestScheme === 'https' ? 443 : 80);

    if (
        isset($originParts['user']) ||
        isset($originParts['path']) ||
        isset($originParts['query']) ||
        isset($originParts['fragment']) ||
        strtolower($originParts['scheme']) !== $requestScheme ||
        strtolower($originParts['host']) !== strtolower($hostParts['host'] ?? '') ||
        $originPort !== $requestPort
    ) {
        throw new HttpError(403, 'Origine de requête non autorisée.');
    }
}

function app_normalize_menu_item(array $payload): array
{
    $category = app_require_text($payload['category'] ?? null, 'Catégorie', 20);
    if (!in_array($category, MENU_CATEGORIES, true)) {
        throw new HttpError(400, 'Choisissez une catégorie de menu valide.');
    }
    $priceCents = app_integer($payload['priceCents'] ?? null, 'Prix', 1, 100000000);
    $imageUrl = app_optional_text($payload['imageUrl'] ?? '', 'URL de la photo', 1000);
    if ($imageUrl !== '' && !app_is_uploaded_image_path($imageUrl)) {
        $imageParts = parse_url($imageUrl);
        if (!is_array($imageParts) || empty($imageParts['scheme']) || empty($imageParts['host'])) {
            throw new HttpError(400, 'Saisissez une URL de photo valide.');
        }
        if (strtolower($imageParts['scheme']) !== 'https') {
            throw new HttpError(400, 'Saisissez une URL de photo HTTPS valide.');
        }
    }
    return [
        'allergens' => app_optional_text($payload['allergens'] ?? '', 'Allergènes', 500),
        'available' => ($payload['available'] ?? true) === false ? 0 : 1,
        'category' => $category,
        'description' => app_require_text($payload['description'] ?? null, 'Description', 2000),
        'ingredients' => app_optional_text($payload['ingredients'] ?? '', 'Ingrédients', 1000),
        'imageUrl' => $imageUrl,
        'name' => app_require_text($payload['name'] ?? null, 'Nom du plat', 120),
        'priceCents' => $priceCents,
    ];
}

function app_is_uploaded_image_path(string $path): bool
{
    return preg_match('~^/uploads/[a-f0-9]{32}\.(?:jpg|png|webp)$~D', $path) === 1;
}

function app_store_uploaded_image(): array
{
    $contentLength = filter_var($_SERVER['CONTENT_LENGTH'] ?? null, FILTER_VALIDATE_INT);
    if ($contentLength !== false && $contentLength > MAX_IMAGE_BYTES + 65536) {
        throw new HttpError(413, 'L’image dépasse la taille maximale de 8 Mo.');
    }
    $file = $_FILES['image'] ?? null;
    if (!is_array($file) || !isset($file['error'], $file['tmp_name'], $file['size']) || is_array($file['error'])) {
        throw new HttpError(400, 'Sélectionnez une image à envoyer.');
    }
    if ((int) $file['error'] !== UPLOAD_ERR_OK) {
        if (in_array((int) $file['error'], [UPLOAD_ERR_INI_SIZE, UPLOAD_ERR_FORM_SIZE], true)) {
            throw new HttpError(413, 'La limite de téléversement configurée par PHP est dépassée.');
        }
        throw new HttpError(400, 'Le téléversement de l’image a échoué. Réessayez.');
    }
    if (!is_uploaded_file((string) $file['tmp_name'])) {
        throw new HttpError(400, 'Le fichier reçu n’est pas un téléversement valide.');
    }
    $size = (int) $file['size'];
    if ($size < 1 || $size > MAX_IMAGE_BYTES) {
        throw new HttpError(413, 'L’image doit peser au maximum 8 Mo.');
    }

    $imageInfo = getimagesize((string) $file['tmp_name']);
    $mime = is_array($imageInfo) ? ($imageInfo['mime'] ?? '') : '';
    $extensions = ['image/jpeg' => 'jpg', 'image/png' => 'png', 'image/webp' => 'webp'];
    if (!is_string($mime) || !isset($extensions[$mime])) {
        throw new HttpError(400, 'Format non accepté. Utilisez une image JPEG, PNG ou WebP.');
    }
    if (
        !is_array($imageInfo) ||
        $imageInfo[0] < 1 || $imageInfo[1] < 1 ||
        $imageInfo[0] > 8000 || $imageInfo[1] > 8000 ||
        $imageInfo[0] * $imageInfo[1] > 40000000
    ) {
        throw new HttpError(400, 'L’image est invalide ou ses dimensions sont trop grandes.');
    }

    $directory = __DIR__ . DIRECTORY_SEPARATOR . 'uploads';
    if (!is_dir($directory) && !mkdir($directory, 0770, true) && !is_dir($directory)) {
        throw new RuntimeException('Impossible de créer le dossier de stockage des images.');
    }
    $filename = bin2hex(random_bytes(16)) . '.' . $extensions[$mime];
    $destination = $directory . DIRECTORY_SEPARATOR . $filename;
    if (!move_uploaded_file((string) $file['tmp_name'], $destination)) {
        throw new RuntimeException('Impossible d’enregistrer l’image téléversée.');
    }
    return ['imageUrl' => '/uploads/' . $filename];
}

function app_hash_session(string $token, array $config): string
{
    return hash_hmac('sha256', $token, $config['sessionSecret']);
}

function app_get_session(PDO $database, array $config): ?array
{
    $token = $_COOKIE[SESSION_COOKIE] ?? '';
    if (!is_string($token) || $token === '' || strlen($token) > 200) {
        return null;
    }
    $statement = $database->prepare('SELECT username, role, expires_at FROM staff_sessions WHERE token_hash = ?');
    $statement->execute([app_hash_session($token, $config)]);
    $session = $statement->fetch();
    if (!$session) {
        return null;
    }
    if ((int) $session['expires_at'] <= (int) floor(microtime(true) * 1000)) {
        $delete = $database->prepare('DELETE FROM staff_sessions WHERE token_hash = ?');
        $delete->execute([app_hash_session($token, $config)]);
        return null;
    }
    return ['username' => $session['username'], 'role' => $session['role']];
}

function app_require_role(PDO $database, array $config, array $roles): array
{
    $session = app_get_session($database, $config);
    if ($session === null) {
        throw new HttpError(401, 'Connectez-vous avec un compte du personnel.');
    }
    if (!in_array($session['role'], $roles, true)) {
        throw new HttpError(403, 'Votre rôle ne permet pas cette action.');
    }
    return $session;
}

function app_menu_items(PDO $database, bool $availableOnly = true): array
{
    $query = 'SELECT id, category, name, description, ingredients, price_cents AS priceCents,
                     allergens, image_url AS imageUrl, available
              FROM menu_items ' . ($availableOnly ? 'WHERE available = 1 ' : '') . '
              ORDER BY CASE category WHEN \'entrees\' THEN 1 WHEN \'plats\' THEN 2
                       WHEN \'desserts\' THEN 3 ELSE 4 END, name';
    $rows = $database->query($query)->fetchAll();
    foreach ($rows as &$row) {
        $row['id'] = (int) $row['id'];
        $row['priceCents'] = (int) $row['priceCents'];
        $row['available'] = (bool) $row['available'];
    }
    unset($row);
    return $rows;
}

function app_site_settings(PDO $database, array $config): array
{
    $settings = [
        'restaurantName' => $config['restaurantName'],
        'address' => $config['address'],
        'city' => $config['city'],
        'phone' => $config['phone'],
        'email' => $config['email'],
        'openDays' => $config['openDays'],
        'lunchHours' => $config['lunchHours'],
        'dinnerHours' => $config['dinnerHours'],
        'openingYear' => $config['openingYear'],
        'heroTagline' => 'Cuisine française contemporaine',
        'heroTitle' => 'Le goût des belles choses.',
        'heroDescription' => 'Une table chaleureuse, des assiettes de saison et une cuisine raffinée au cœur de Paris.',
        'welcomeTitle' => 'Une maison de goût et de partage.',
        'welcomeDescription' => 'Ruch-RestoDA célèbre une cuisine française contemporaine, inspirée par les saisons et travaillée avec soin.',
        'heroImage1' => '',
        'heroImage2' => '',
        'heroImage3' => '',
        'welcomeImage' => '',
        'welcomeSecondaryImage' => '',
        'experienceCuisineImage' => '',
        'experienceRoomImage' => '',
        'experienceTastingImage' => '',
    ];
    $stored = $database->query('SELECT settings_json FROM site_settings WHERE id = 1')->fetchColumn();
    if ($stored !== false) {
        $decoded = json_decode((string) $stored, true, 512, JSON_THROW_ON_ERROR);
        if (!is_array($decoded)) {
            throw new RuntimeException('Les paramètres du site sont invalides.');
        }
        foreach ($settings as $key => $default) {
            if (isset($decoded[$key]) && is_string($decoded[$key])) {
                $settings[$key] = $decoded[$key];
            }
        }
    }
    return $settings;
}

function app_normalize_site_settings(array $payload): array
{
    $textLimits = [
        'restaurantName' => 120, 'address' => 200, 'city' => 120, 'phone' => 40,
        'email' => 200, 'openDays' => 160, 'lunchHours' => 100, 'dinnerHours' => 100,
        'openingYear' => 4, 'heroTagline' => 120, 'heroTitle' => 160,
        'heroDescription' => 500, 'welcomeTitle' => 160, 'welcomeDescription' => 700,
    ];
    $imageKeys = [
        'heroImage1', 'heroImage2', 'heroImage3', 'welcomeImage', 'welcomeSecondaryImage',
        'experienceCuisineImage', 'experienceRoomImage', 'experienceTastingImage',
    ];
    $settings = [];
    foreach ($textLimits as $key => $maxLength) {
        $settings[$key] = app_require_text($payload[$key] ?? null, $key, $maxLength);
    }
    foreach ($imageKeys as $key) {
        $imageUrl = app_optional_text($payload[$key] ?? '', $key, 1000);
        if ($imageUrl !== '') {
            $parts = parse_url($imageUrl);
            if (!app_is_uploaded_image_path($imageUrl) && (!is_array($parts) || strtolower($parts['scheme'] ?? '') !== 'https' || empty($parts['host']) || isset($parts['user']) || isset($parts['pass']))) {
                throw new HttpError(400, 'Les photos doivent utiliser des URL HTTPS valides.');
            }
        }
        $settings[$key] = $imageUrl;
    }
    return $settings;
}

function app_order_items(PDO $database, int $orderId): array
{
    $statement = $database->prepare(
        'SELECT id, menu_item_id AS menuItemId, name_snapshot AS name,
                price_snapshot_cents AS priceCents, quantity, allergens_snapshot AS allergens
         FROM order_items WHERE order_id = ? ORDER BY id'
    );
    $statement->execute([$orderId]);
    $items = $statement->fetchAll();
    foreach ($items as &$item) {
        $item['id'] = (int) $item['id'];
        $item['menuItemId'] = $item['menuItemId'] === null ? null : (int) $item['menuItemId'];
        $item['priceCents'] = (int) $item['priceCents'];
        $item['quantity'] = (int) $item['quantity'];
    }
    unset($item);
    return $items;
}

function app_read_order(PDO $database, int $orderId): array
{
    $statement = $database->prepare(
        'SELECT o.id, o.service_mode AS serviceMode, o.table_number AS tableNumber,
                o.guest_name AS guestName, o.guest_phone AS guestPhone, o.notes,
                o.source, o.created_by AS createdBy, o.status, o.created_at AS createdAt,
                o.updated_at AS updatedAt, i.id AS invoiceId, i.invoice_number AS invoiceNumber,
                i.total_cents AS invoiceTotalCents, i.status AS invoiceStatus
         FROM orders o LEFT JOIN invoices i ON i.order_id = o.id WHERE o.id = ?'
    );
    $statement->execute([$orderId]);
    $order = $statement->fetch();
    if (!$order) {
        throw new HttpError(404, 'Commande introuvable.');
    }
    foreach (['id', 'invoiceId', 'invoiceTotalCents'] as $field) {
        $order[$field] = $order[$field] === null ? null : (int) $order[$field];
    }
    $order['items'] = app_order_items($database, $orderId);
    return $order;
}

function app_list_orders(PDO $database): array
{
    $ids = $database->query('SELECT id FROM orders ORDER BY created_at DESC LIMIT 200')->fetchAll(PDO::FETCH_COLUMN);
    return array_map(static fn($id): array => app_read_order($database, (int) $id), $ids);
}

function app_create_order(PDO $database, array $payload, string $source, ?string $staffUsername = null): array
{
    $items = $payload['items'] ?? null;
    if (!is_array($items) || !array_is_list($items) || count($items) < 1 || count($items) > 50) {
        throw new HttpError(400, 'Ajoutez au moins un article à la commande.');
    }
    $serviceMode = app_require_text($payload['serviceMode'] ?? null, 'Mode de service', 20);
    if (!in_array($serviceMode, ['dine_in', 'takeaway'], true)) {
        throw new HttpError(400, 'Choisissez sur place ou à emporter.');
    }
    $tableNumber = $serviceMode === 'dine_in'
        ? app_optional_text($payload['tableNumber'] ?? '', 'Numéro de table', 20)
        : '';
    $guestName = $source === 'customer'
        ? app_require_text($payload['guestName'] ?? null, 'Nom du client', 120)
        : (app_optional_text($payload['guestName'] ?? '', 'Nom du client', 120) ?: 'Client');
    $guestPhone = $source === 'customer'
        ? app_require_text($payload['guestPhone'] ?? null, 'Téléphone du client', 40)
        : app_optional_text($payload['guestPhone'] ?? '', 'Téléphone du client', 40);
    $notes = app_optional_text($payload['notes'] ?? '', 'Note', 1000);

    $requestedItems = [];
    foreach ($items as $item) {
        if (!is_array($item)) {
            throw new HttpError(400, 'Un article ou une quantité de la commande est invalide.');
        }
        $menuItemId = app_integer($item['menuItemId'] ?? null, 'Numéro de plat', 1, PHP_INT_MAX);
        $quantity = app_integer($item['quantity'] ?? null, 'Quantité', 1, 99);
        $requestedItems[$menuItemId] = ($requestedItems[$menuItemId] ?? 0) + $quantity;
        if ($requestedItems[$menuItemId] > 99) {
            throw new HttpError(400, 'La quantité maximale par plat est de 99.');
        }
    }

    $findItem = $database->prepare(
        'SELECT id, name, price_cents AS priceCents, allergens
         FROM menu_items WHERE id = ? AND available = 1'
    );
    $validatedItems = [];
    foreach ($requestedItems as $id => $quantity) {
        $findItem->execute([$id]);
        $menuItem = $findItem->fetch();
        if (!$menuItem) {
            throw new HttpError(400, 'Un plat n’est plus disponible. Actualisez la carte.');
        }
        $validatedItems[] = [
            'id' => (int) $menuItem['id'],
            'name' => $menuItem['name'],
            'priceCents' => (int) $menuItem['priceCents'],
            'allergens' => $menuItem['allergens'],
            'quantity' => $quantity,
        ];
    }

    $timestamp = gmdate('Y-m-d\TH:i:s\Z');
    $database->beginTransaction();
    try {
        $insertOrder = $database->prepare(
            'INSERT INTO orders (service_mode, table_number, guest_name, guest_phone, notes, source, created_by, status, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
        );
        $insertOrder->execute([
            $serviceMode,
            $tableNumber !== '' ? $tableNumber : null,
            $guestName,
            $guestPhone,
            $notes,
            $source,
            $staffUsername,
            $source === 'customer' ? 'pending_validation' : 'accepted',
            $timestamp,
            $timestamp,
        ]);
        $orderId = (int) $database->lastInsertId();
        $insertItem = $database->prepare(
            'INSERT INTO order_items (order_id, menu_item_id, name_snapshot, price_snapshot_cents, quantity, allergens_snapshot)
             VALUES (?, ?, ?, ?, ?, ?)'
        );
        foreach ($validatedItems as $item) {
            $insertItem->execute([$orderId, $item['id'], $item['name'], $item['priceCents'], $item['quantity'], $item['allergens']]);
        }
        $database->commit();
        return app_read_order($database, $orderId);
    } catch (Throwable $error) {
        if ($database->inTransaction()) {
            $database->rollBack();
        }
        throw $error;
    }
}

function app_list_reservations(PDO $database): array
{
    $reservations = $database->query(
        'SELECT id, guest_name AS guestName, guest_phone AS guestPhone,
                reservation_date AS reservationDate, reservation_time AS reservationTime,
                guest_count AS guestCount, notes, status, created_at AS createdAt
         FROM reservations ORDER BY reservation_date, reservation_time, id'
    )->fetchAll();
    foreach ($reservations as &$reservation) {
        $reservation['id'] = (int) $reservation['id'];
        $reservation['guestCount'] = (int) $reservation['guestCount'];
    }
    unset($reservation);
    return $reservations;
}

function app_create_reservation(PDO $database, array $payload): array
{
    $date = app_require_text($payload['date'] ?? null, 'Date', 10);
    $time = app_require_text($payload['time'] ?? null, 'Heure', 5);
    $dateObject = DateTimeImmutable::createFromFormat('!Y-m-d', $date, new DateTimeZone('UTC'));
    if (
        !preg_match('/^\d{4}-\d{2}-\d{2}$/', $date) ||
        !$dateObject ||
        $dateObject->format('Y-m-d') !== $date ||
        $date < gmdate('Y-m-d')
    ) {
        throw new HttpError(400, 'Choisissez une date valide à partir d’aujourd’hui.');
    }
    if (!preg_match('/^([01]\d|2[0-3]):[0-5]\d$/', $time)) {
        throw new HttpError(400, 'Choisissez une heure valide.');
    }
    $guests = app_integer($payload['guests'] ?? null, 'Nombre de convives', 1, 100);
    $createdAt = gmdate('Y-m-d\TH:i:s\Z');
    $statement = $database->prepare(
        'INSERT INTO reservations (guest_name, guest_phone, reservation_date, reservation_time, guest_count, notes, status, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, \'pending\', ?, ?)'
    );
    $statement->execute([
        app_require_text($payload['guestName'] ?? null, 'Nom du client', 120),
        app_require_text($payload['guestPhone'] ?? null, 'Téléphone du client', 40),
        $date,
        $time,
        $guests,
        app_optional_text($payload['notes'] ?? '', 'Note', 1000),
        $createdAt,
        $createdAt,
    ]);
    return ['id' => (int) $database->lastInsertId(), 'status' => 'pending'];
}

function app_build_invoice(PDO $database, int $orderId): array
{
    $order = app_read_order($database, $orderId);
    if (!in_array($order['status'], ['accepted', 'preparing', 'ready'], true)) {
        throw new HttpError(409, 'La commande doit être validée avant la facturation.');
    }
    $timestamp = gmdate('Y-m-d\TH:i:s\Z');
    $database->beginTransaction();
    try {
        $query = $database->prepare(
            'SELECT id, invoice_number AS invoiceNumber, order_id AS orderId,
                    total_cents AS totalCents, status, issued_at AS issuedAt, paid_at AS paidAt
             FROM invoices WHERE order_id = ?'
        );
        $query->execute([$orderId]);
        $invoice = $query->fetch();
        if (!$invoice) {
            $totalCents = 0;
            foreach ($order['items'] as $item) {
                $totalCents += $item['priceCents'] * $item['quantity'];
                if ($totalCents > PHP_INT_MAX) {
                    throw new HttpError(400, 'Le total de la commande n’est pas valide.');
                }
            }
            if ($totalCents <= 0) {
                throw new HttpError(400, 'Le total de la commande n’est pas valide.');
            }
            $insert = $database->prepare(
                'INSERT INTO invoices (invoice_number, order_id, total_cents, status, issued_at)
                 VALUES (?, ?, ?, \'issued\', ?)'
            );
            $number = sprintf('FACT-%s-%06d', gmdate('Y'), $orderId);
            $insert->execute([$number, $orderId, $totalCents, $timestamp]);
            $query->execute([$orderId]);
            $invoice = $query->fetch();
        }
        $invoice['id'] = (int) $invoice['id'];
        $invoice['orderId'] = (int) $invoice['orderId'];
        $invoice['totalCents'] = (int) $invoice['totalCents'];
        $database->commit();
        return [...$invoice, 'order' => $order];
    } catch (Throwable $error) {
        if ($database->inTransaction()) {
            $database->rollBack();
        }
        throw $error;
    }
}

function app_check_login_rate_limit(PDO $database): void
{
    $address = (string) ($_SERVER['REMOTE_ADDR'] ?? 'unknown');
    $now = (int) floor(microtime(true) * 1000);
    $query = $database->prepare('SELECT attempts, reset_at FROM login_attempts WHERE address = ?');
    $query->execute([$address]);
    $attempt = $query->fetch(PDO::FETCH_ASSOC);
    if ($attempt !== false && (int) $attempt['reset_at'] <= $now) {
        $database->prepare('DELETE FROM login_attempts WHERE address = ?')->execute([$address]);
        return;
    }
    if ($attempt !== false && (int) $attempt['attempts'] > 10) {
        throw new HttpError(429, 'Trop de tentatives de connexion. Réessayez dans quelques minutes.');
    }
}

function app_record_failed_login(PDO $database): void
{
    $address = (string) ($_SERVER['REMOTE_ADDR'] ?? 'unknown');
    $now = (int) floor(microtime(true) * 1000);
    $resetAt = $now + 900000;
    $statement = $database->prepare(
        'INSERT INTO login_attempts (address, attempts, reset_at) VALUES (?, 1, ?)
         ON CONFLICT(address) DO UPDATE SET
            attempts = CASE WHEN reset_at <= ? THEN 1 ELSE attempts + 1 END,
            reset_at = CASE WHEN reset_at <= ? THEN excluded.reset_at ELSE reset_at END'
    );
    $statement->execute([$address, $resetAt, $now, $now]);
}

function app_reset_login_attempts(PDO $database): void
{
    $address = (string) ($_SERVER['REMOTE_ADDR'] ?? 'unknown');
    $database->prepare('DELETE FROM login_attempts WHERE address = ?')->execute([$address]);
}

function app_read_cookie(string $name): string
{
    $cookie = $_COOKIE[$name] ?? '';
    return is_string($cookie) ? $cookie : '';
}

function app_cookie_options(int $expires): array
{
    return [
        'expires' => $expires,
        'path' => '/',
        'secure' => !empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off',
        'httponly' => true,
        'samesite' => 'Strict',
    ];
}

function app_handle_api(PDO $database, array $config, string $method, string $path): void
{
    if (in_array($method, ['POST', 'PUT', 'PATCH', 'DELETE'], true)) {
        app_validate_origin();
    }

    if ($path === '/api/staff/images' && $method === 'POST') {
        app_require_role($database, $config, ['cashier']);
        app_json_response(201, app_store_uploaded_image());
        return;
    }

    if ($path === '/api/staff/site-settings' && $method === 'PUT') {
        app_require_role($database, $config, ['cashier']);
        $settings = app_normalize_site_settings(app_read_json());
        $statement = $database->prepare(
            'INSERT INTO site_settings (id, settings_json) VALUES (1, ?)
             ON CONFLICT(id) DO UPDATE SET settings_json = excluded.settings_json'
        );
        $statement->execute([json_encode($settings, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE)]);
        app_json_response(200, $settings);
        return;
    }

    if ($path === '/api/config' && $method === 'GET') {
        app_json_response(200, [
            ...app_site_settings($database, $config),
            'currency' => $config['currency'],
            'rating' => $config['rating'],
            'reviewCount' => $config['reviewCount'],
            'demoMode' => true,
        ]);
        return;
    }
    if ($path === '/api/menu' && $method === 'GET') {
        app_json_response(200, app_menu_items($database));
        return;
    }
    if ($path === '/api/auth/login' && $method === 'POST') {
        app_check_login_rate_limit($database);
        $payload = app_read_json();
        $role = app_require_text($payload['role'] ?? null, 'Rôle', 20);
        $username = app_require_text($payload['username'] ?? null, 'Identifiant', 120);
        $password = app_require_text($payload['password'] ?? null, 'Mot de passe', 1024);
        $account = null;
        foreach ($config['accounts'] as $candidate) {
            if ($candidate['role'] === $role && $candidate['username'] === $username) {
                $account = $candidate;
                break;
            }
        }
        $key = $config['sessionSecret'] . ':' . $username;
        $providedHash = hash_hmac('sha256', $password, $key, true);
        $expectedHash = hash_hmac('sha256', $account['password'] ?? $config['sessionSecret'], $key, true);
        if ($account === null || !hash_equals($expectedHash, $providedHash)) {
            app_record_failed_login($database);
            throw new HttpError(401, 'Identifiant, mot de passe ou rôle incorrect.');
        }

        app_reset_login_attempts($database);
        $token = rtrim(strtr(base64_encode(random_bytes(32)), '+/', '-_'), '=');
        $database->prepare('DELETE FROM staff_sessions WHERE expires_at <= ?')
            ->execute([(int) floor(microtime(true) * 1000)]);
        $database->prepare('INSERT INTO staff_sessions (token_hash, username, role, expires_at) VALUES (?, ?, ?, ?)')
            ->execute([
                app_hash_session($token, $config),
                $account['username'],
                $account['role'],
                (int) floor(microtime(true) * 1000) + SESSION_LIFETIME_SECONDS * 1000,
            ]);
        setcookie(SESSION_COOKIE, $token, app_cookie_options(time() + SESSION_LIFETIME_SECONDS));
        app_json_response(200, ['username' => $account['username'], 'role' => $account['role']]);
        return;
    }
    if ($path === '/api/auth/logout' && $method === 'POST') {
        $token = app_read_cookie(SESSION_COOKIE);
        if ($token !== '') {
            $database->prepare('DELETE FROM staff_sessions WHERE token_hash = ?')
                ->execute([app_hash_session($token, $config)]);
        }
        setcookie(SESSION_COOKIE, '', app_cookie_options(time() - 3600));
        app_json_response(200, ['ok' => true]);
        return;
    }
    if ($path === '/api/auth/me' && $method === 'GET') {
        app_json_response(200, app_require_role($database, $config, ['server', 'cashier', 'kitchen']));
        return;
    }
    if ($path === '/api/staff/orders' && $method === 'GET') {
        app_require_role($database, $config, ['server', 'cashier', 'kitchen']);
        app_json_response(200, app_list_orders($database));
        return;
    }
    if ($path === '/api/staff/reservations' && $method === 'GET') {
        app_require_role($database, $config, ['cashier']);
        app_json_response(200, app_list_reservations($database));
        return;
    }
    if ($path === '/api/staff/menu' && $method === 'GET') {
        app_require_role($database, $config, ['cashier']);
        app_json_response(200, app_menu_items($database, false));
        return;
    }
    if ($path === '/api/orders' && $method === 'POST') {
        app_json_response(201, app_create_order($database, app_read_json(), 'customer'));
        return;
    }
    if ($path === '/api/reservations' && $method === 'POST') {
        app_json_response(201, app_create_reservation($database, app_read_json()));
        return;
    }
    if ($path === '/api/staff/orders' && $method === 'POST') {
        $user = app_require_role($database, $config, ['server']);
        app_json_response(201, app_create_order($database, app_read_json(), 'server', $user['username']));
        return;
    }
    if ($path === '/api/menu' && $method === 'POST') {
        app_require_role($database, $config, ['cashier']);
        $item = app_normalize_menu_item(app_read_json());
        $statement = $database->prepare(
            'INSERT INTO menu_items (category, name, description, ingredients, price_cents, allergens, image_url, available, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
        );
        $statement->execute([
            $item['category'], $item['name'], $item['description'], $item['ingredients'], $item['priceCents'],
            $item['allergens'], $item['imageUrl'], $item['available'], gmdate('Y-m-d\TH:i:s\Z'),
        ]);
        app_json_response(201, ['id' => (int) $database->lastInsertId(), ...$item]);
        return;
    }

    if (preg_match('~^/api/orders/([^/]+)/(accept|reject|kitchen|invoice)$~', $path, $match) && $method === 'POST') {
        $orderId = app_parse_id($match[1], 'Numéro de commande');
        $action = $match[2];
        if ($action === 'accept' || $action === 'reject') {
            app_require_role($database, $config, ['server']);
            $current = app_read_order($database, $orderId);
            if ($current['status'] !== 'pending_validation') {
                throw new HttpError(409, 'Cette commande a déjà été traitée.');
            }
            $nextStatus = $action === 'accept' ? 'accepted' : 'rejected';
            $database->prepare('UPDATE orders SET status = ?, updated_at = ? WHERE id = ?')
                ->execute([$nextStatus, gmdate('Y-m-d\TH:i:s\Z'), $orderId]);
            app_json_response(200, app_read_order($database, $orderId));
            return;
        }
        if ($action === 'kitchen') {
            app_require_role($database, $config, ['kitchen']);
            $current = app_read_order($database, $orderId);
            $nextStatus = $current['status'] === 'accepted'
                ? 'preparing'
                : ($current['status'] === 'preparing' ? 'ready' : '');
            if ($nextStatus === '') {
                throw new HttpError(409, 'Cette commande ne peut pas changer d’état en cuisine.');
            }
            $database->prepare('UPDATE orders SET status = ?, updated_at = ? WHERE id = ?')
                ->execute([$nextStatus, gmdate('Y-m-d\TH:i:s\Z'), $orderId]);
            app_json_response(200, app_read_order($database, $orderId));
            return;
        }
        app_require_role($database, $config, ['cashier']);
        app_json_response(201, app_build_invoice($database, $orderId));
        return;
    }

    if (preg_match('~^/api/menu/([^/]+)$~', $path, $match)) {
        $id = app_parse_id($match[1], 'Numéro de plat');
        if ($method === 'PUT') {
            app_require_role($database, $config, ['cashier']);
            $item = app_normalize_menu_item(app_read_json());
            $statement = $database->prepare(
                'UPDATE menu_items SET category = ?, name = ?, description = ?, ingredients = ?, price_cents = ?,
                    allergens = ?, image_url = ?, available = ? WHERE id = ?'
            );
            $statement->execute([
                $item['category'], $item['name'], $item['description'], $item['ingredients'], $item['priceCents'],
                $item['allergens'], $item['imageUrl'], $item['available'], $id,
            ]);
            if ($statement->rowCount() === 0) {
                $check = $database->prepare('SELECT 1 FROM menu_items WHERE id = ?');
                $check->execute([$id]);
                if (!$check->fetchColumn()) {
                    throw new HttpError(404, 'Plat introuvable.');
                }
            }
            app_json_response(200, ['id' => $id, ...$item]);
            return;
        }
        if ($method === 'DELETE') {
            app_require_role($database, $config, ['cashier']);
            $statement = $database->prepare('UPDATE menu_items SET available = 0 WHERE id = ? AND available = 1');
            $statement->execute([$id]);
            if ($statement->rowCount() === 0) {
                throw new HttpError(404, 'Plat introuvable ou déjà désactivé.');
            }
            app_json_response(200, ['ok' => true]);
            return;
        }
    }

    if (preg_match('~^/api/reservations/([^/]+)$~', $path, $match) && $method === 'PATCH') {
        app_require_role($database, $config, ['cashier']);
        $id = app_parse_id($match[1], 'Numéro de réservation');
        $payload = app_read_json();
        $status = $payload['status'] ?? null;
        if (!in_array($status, ['confirmed', 'cancelled'], true)) {
            throw new HttpError(400, 'Choisissez confirmer ou annuler la réservation.');
        }
        $statement = $database->prepare(
            'UPDATE reservations SET status = ?, updated_at = ? WHERE id = ? AND status = \'pending\''
        );
        $statement->execute([$status, gmdate('Y-m-d\TH:i:s\Z'), $id]);
        if ($statement->rowCount() === 0) {
            $check = $database->prepare('SELECT id FROM reservations WHERE id = ?');
            $check->execute([$id]);
            if (!$check->fetchColumn()) {
                throw new HttpError(404, 'Réservation introuvable.');
            }
            throw new HttpError(409, 'Cette réservation a déjà été traitée.');
        }
        app_json_response(200, ['id' => $id, 'status' => $status]);
        return;
    }

    if (preg_match('~^/api/invoices/([^/]+)/pay$~', $path, $match) && $method === 'POST') {
        app_require_role($database, $config, ['cashier']);
        $id = app_parse_id($match[1], 'Numéro de facture');
        $statement = $database->prepare(
            'UPDATE invoices SET status = \'paid\', paid_at = ? WHERE id = ? AND status = \'issued\''
        );
        $statement->execute([gmdate('Y-m-d\TH:i:s\Z'), $id]);
        if ($statement->rowCount() === 0) {
            $check = $database->prepare('SELECT status FROM invoices WHERE id = ?');
            $check->execute([$id]);
            $invoiceStatus = $check->fetchColumn();
            if ($invoiceStatus === false) {
                throw new HttpError(404, 'Facture introuvable.');
            }
            if ($invoiceStatus !== 'paid') {
                throw new HttpError(409, 'Cette facture ne peut pas être réglée.');
            }
        }
        app_json_response(200, ['id' => $id, 'status' => 'paid']);
        return;
    }

    throw new HttpError(404, 'Route API introuvable.');
}

header("Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com data:; img-src 'self' https: data:; connect-src 'self'; form-action 'self'; base-uri 'self'; frame-ancestors 'none'");
header('Referrer-Policy: strict-origin-when-cross-origin');
header('X-Content-Type-Options: nosniff');
header('X-Frame-Options: DENY');

try {
    app_load_env_file();
    $config = app_read_config();
    $database = app_database($config);
    $path = parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH) ?: '/';
    if (!str_starts_with($path, '/api/')) {
        throw new HttpError(404, 'Route API introuvable.');
    }
    app_handle_api($database, $config, $_SERVER['REQUEST_METHOD'] ?? 'GET', $path);
} catch (HttpError $error) {
    app_json_response($error->status, ['error' => $error->getMessage()]);
} catch (Throwable $error) {
    error_log('Erreur du serveur Ruch-RestoDA : ' . $error->getMessage());
    app_json_response(500, ['error' => 'Une erreur interne est survenue.']);
}
