<?php
declare(strict_types=1);

function assertSameValue(mixed $expected, mixed $actual, string $message): void
{
    if ($expected !== $actual) {
        throw new RuntimeException($message . ' (attendu : ' . var_export($expected, true) . ', reçu : ' . var_export($actual, true) . ')');
    }
}

function assertTrueValue(bool $condition, string $message): void
{
    if (!$condition) {
        throw new RuntimeException($message);
    }
}

function requestApi(string $baseUrl, string $path, string $method = 'GET', ?array $body = null, ?string $cookie = null): array
{
    $headers = ['Accept: application/json', 'Origin: ' . $baseUrl];
    if ($body !== null) {
        $headers[] = 'Content-Type: application/json';
    }
    if ($cookie !== null) {
        $headers[] = 'Cookie: ' . $cookie;
    }
    $options = [
        'http' => [
            'method' => $method,
            'header' => implode("\r\n", $headers),
            'ignore_errors' => true,
            'timeout' => 5,
        ],
    ];
    if ($body !== null) {
        $options['http']['content'] = json_encode($body, JSON_THROW_ON_ERROR);
    }
    $context = stream_context_create($options);
    $responseBody = @file_get_contents($baseUrl . $path, false, $context);
    $responseHeaders = $http_response_header ?? [];
    $status = 0;
    foreach ($responseHeaders as $header) {
        if (preg_match('~^HTTP/\S+\s+(\d{3})~', $header, $match)) {
            $status = (int) $match[1];
            break;
        }
    }
    $decoded = null;
    if ($responseBody !== false && $responseBody !== '') {
        $decoded = json_decode($responseBody, true);
    }
    $setCookie = '';
    foreach ($responseHeaders as $header) {
        if (stripos($header, 'Set-Cookie:') === 0) {
            $setCookie = trim(explode(';', substr($header, strlen('Set-Cookie:')))[0]);
            break;
        }
    }
    return ['status' => $status, 'json' => $decoded, 'cookie' => $setCookie, 'body' => $responseBody];
}

function uploadImage(string $baseUrl, string $cookie, string $imageBytes): array
{
    $boundary = 'ruch-' . bin2hex(random_bytes(12));
    $body = '--' . $boundary . "\r\n"
        . "Content-Disposition: form-data; name=\"image\"; filename=\"test.png\"\r\n"
        . "Content-Type: image/png\r\n\r\n"
        . $imageBytes . "\r\n--" . $boundary . "--\r\n";
    $context = stream_context_create([
        'http' => [
            'method' => 'POST',
            'header' => implode("\r\n", [
                'Accept: application/json',
                'Origin: ' . $baseUrl,
                'Cookie: ' . $cookie,
                'Content-Type: multipart/form-data; boundary=' . $boundary,
            ]),
            'content' => $body,
            'ignore_errors' => true,
            'timeout' => 5,
        ],
    ]);
    $responseBody = @file_get_contents($baseUrl . '/api/staff/images', false, $context);
    $status = 0;
    foreach ($http_response_header ?? [] as $header) {
        if (preg_match('~^HTTP/\S+\s+(\d{3})~', $header, $match)) {
            $status = (int) $match[1];
            break;
        }
    }
    return ['status' => $status, 'json' => json_decode((string) $responseBody, true)];
}

function loginAs(string $baseUrl, string $role, string $username, string $password): string
{
    $response = requestApi($baseUrl, '/api/auth/login', 'POST', compact('role', 'username', 'password'));
    assertSameValue(200, $response['status'], 'La connexion du rôle ' . $role . ' doit réussir.');
    assertTrueValue($response['cookie'] !== '', 'La connexion doit renvoyer un cookie de session.');
    return $response['cookie'];
}

$root = dirname(__DIR__);
$temporaryDirectory = sys_get_temp_dir() . DIRECTORY_SEPARATOR . 'ruch-restoda-' . bin2hex(random_bytes(6));
if (!mkdir($temporaryDirectory, 0700, true)) {
    throw new RuntimeException('Impossible de préparer le dossier temporaire des tests.');
}
$databasePath = $temporaryDirectory . DIRECTORY_SEPARATOR . 'test.sqlite';
$logPath = $temporaryDirectory . DIRECTORY_SEPARATOR . 'server.log';
$uploadedImagePath = null;
$legacyDatabase = new PDO('sqlite:' . $databasePath);
$legacyDatabase->exec(<<<'SQL'
    CREATE TABLE menu_items (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        category TEXT NOT NULL,
        name TEXT NOT NULL,
        description TEXT NOT NULL,
        price_cents INTEGER NOT NULL,
        allergens TEXT NOT NULL DEFAULT '',
        image_url TEXT NOT NULL DEFAULT '',
        available INTEGER NOT NULL DEFAULT 1,
        created_at TEXT NOT NULL
    )
SQL);
unset($legacyDatabase);
$portSocket = stream_socket_server('tcp://127.0.0.1:0', $errorCode, $errorMessage);
if ($portSocket === false) {
    throw new RuntimeException('Impossible de réserver un port de test : ' . $errorMessage);
}
$address = stream_socket_get_name($portSocket, false);
fclose($portSocket);
$port = (int) substr(strrchr((string) $address, ':'), 1);
$baseUrl = 'http://127.0.0.1:' . $port;
$environment = getenv();
if (!is_array($environment)) {
    $environment = [];
}
$environment = array_merge($environment, [
    'CURRENCY' => 'EUR',
    'SESSION_SECRET' => 'this-is-a-test-session-secret-with-more-than-32-bytes',
    'WAITER_USERNAME' => 'test-server',
    'WAITER_PASSWORD' => 'test-waiter-password',
    'CASHIER_USERNAME' => 'test-cashier',
    'CASHIER_PASSWORD' => 'test-cashier-password',
    'KITCHEN_USERNAME' => 'test-kitchen',
    'KITCHEN_PASSWORD' => 'test-kitchen-password',
    'RESTAURANT_NAME' => 'Ruch-RestoDA',
    'DATABASE_PATH' => $databasePath,
]);
$descriptors = [
    0 => ['pipe', 'r'],
    1 => ['file', $logPath, 'a'],
    2 => ['file', $logPath, 'a'],
];
$pipes = [];
$server = proc_open(
    [PHP_BINARY, '-S', '127.0.0.1:' . $port, '-t', $root, $root . DIRECTORY_SEPARATOR . 'router.php'],
    $descriptors,
    $pipes,
    $root,
    $environment
);
if (!is_resource($server)) {
    throw new RuntimeException('Impossible de lancer le serveur PHP pour les tests.');
}
fclose($pipes[0]);

try {
    $ready = false;
    $deadline = microtime(true) + 10;
    while (microtime(true) < $deadline) {
        $probe = requestApi($baseUrl, '/api/config');
        if ($probe['status'] === 200) {
            $ready = true;
            break;
        }
        $processStatus = proc_get_status($server);
        if (!$processStatus['running']) {
            break;
        }
        usleep(100000);
    }
    if (!$ready) {
        $log = is_file($logPath) ? file_get_contents($logPath) : '';
        throw new RuntimeException("Le serveur PHP de test n'a pas démarré.\n" . $log);
    }

    $homePage = requestApi($baseUrl, '/');
    assertSameValue(200, $homePage['status'], 'La page d’accueil doit être servie par PHP.');
    assertTrueValue(str_contains($homePage['body'] ?? '', 'Ruch-RestoDA'), 'La page d’accueil doit contenir le nom du restaurant.');
    assertSameValue(404, requestApi($baseUrl, '/.env.example')['status'], 'Les fichiers de configuration ne doivent pas être servis.');

    $config = requestApi($baseUrl, '/api/config');
    assertSameValue('Ruch-RestoDA', $config['json']['restaurantName'] ?? null, 'Le nom du restaurant doit être configuré.');
    assertSameValue('EUR', $config['json']['currency'] ?? null, 'La devise doit être configurée.');
    assertSameValue(true, $config['json']['demoMode'] ?? null, 'Le mode démonstration doit être indiqué.');
    assertSameValue('bonjour@ruch-restoda.example', $config['json']['email'] ?? null, 'Les coordonnées fictives doivent rester configurées.');

    $menu = requestApi($baseUrl, '/api/menu');
    assertSameValue(200, $menu['status'], 'La carte publique doit être accessible.');
    assertTrueValue(count($menu['json']) >= 10, 'La carte de démonstration doit contenir au moins dix plats.');
    assertTrueValue(in_array('Menu Signature', array_column($menu['json'], 'name'), true), 'Le Menu Signature doit être présent.');
    assertTrueValue(count(array_filter($menu['json'], static fn(array $item): bool => $item['available'] === true)) === count($menu['json']), 'La carte publique ne doit afficher que les plats disponibles.');
    echo "OK - configuration et carte publique\n";

    assertSameValue(401, requestApi($baseUrl, '/api/staff/orders')['status'], 'Les commandes du personnel doivent exiger une connexion.');
    assertSameValue(401, requestApi($baseUrl, '/api/staff/site-settings', 'PUT', [])['status'], 'Les paramètres du site doivent exiger une connexion.');
    assertSameValue(401, requestApi($baseUrl, '/api/staff/images', 'POST')['status'], 'Le téléversement d’image doit exiger une connexion.');
    $invalidOrder = requestApi($baseUrl, '/api/orders', 'POST', [
        'serviceMode' => 'dine_in',
        'tableNumber' => '',
        'guestName' => 'Client de test',
        'guestPhone' => '0000000000',
        'items' => [['menuItemId' => 999999, 'quantity' => 2]],
    ]);
    assertSameValue(400, $invalidOrder['status'], 'Un plat inexistant ne doit pas être commandable.');

    for ($attempt = 0; $attempt < 10; $attempt++) {
        $invalidLogin = requestApi($baseUrl, '/api/auth/login', 'POST', [
            'role' => 'cashier',
            'username' => 'test-cashier',
            'password' => 'wrong-password',
        ]);
        assertSameValue(401, $invalidLogin['status'], 'Une mauvaise connexion doit échouer.');
    }

    $cashierCookie = loginAs($baseUrl, 'cashier', 'test-cashier', 'test-cashier-password');
    $testPng = base64_decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/U2cAAAAASUVORK5CYII=', true);
    if ($testPng === false) {
        throw new RuntimeException('Impossible de décoder l’image de test.');
    }
    $upload = uploadImage($baseUrl, $cashierCookie, $testPng);
    assertSameValue(201, $upload['status'], 'La caisse doit pouvoir téléverser une image.');
    assertTrueValue(preg_match('~^/uploads/[a-f0-9]{32}\.png$~D', $upload['json']['imageUrl'] ?? '') === 1, 'L’image téléversée doit recevoir un chemin sûr.');
    $uploadedImagePath = $root . DIRECTORY_SEPARATOR . str_replace('/', DIRECTORY_SEPARATOR, ltrim($upload['json']['imageUrl'], '/'));
    assertTrueValue(is_file($uploadedImagePath), 'Le fichier image téléversé doit être enregistré sur le serveur.');
    $createdMenuItem = requestApi($baseUrl, '/api/menu', 'POST', [
        'category' => 'plats',
        'name' => 'Plat de test',
        'description' => 'Description de test',
        'ingredients' => 'Légumes de saison, beurre',
        'priceCents' => 1250,
        'allergens' => '',
        'imageUrl' => '',
        'available' => true,
    ], $cashierCookie);
    assertSameValue(201, $createdMenuItem['status'], 'La caisse doit pouvoir ajouter un plat.');
    assertSameValue(1250, $createdMenuItem['json']['priceCents'] ?? null, 'Le prix du plat doit être conservé.');
    assertSameValue('Légumes de saison, beurre', $createdMenuItem['json']['ingredients'] ?? null, 'Les ingrédients du plat doivent être conservés.');

    $siteSettings = [
        'restaurantName' => 'Restaurant de test',
        'address' => '1 rue du Test',
        'city' => 'Paris',
        'phone' => '+33102030405',
        'email' => 'test@example.com',
        'openDays' => 'Mardi au dimanche',
        'lunchHours' => '12 h - 14 h',
        'dinnerHours' => '19 h - 22 h',
        'openingYear' => '2020',
        'heroTagline' => 'Cuisine de test',
        'heroTitle' => 'Une table de test.',
        'heroDescription' => 'Texte d’accueil modifié.',
        'welcomeTitle' => 'Bienvenue au test',
        'welcomeDescription' => 'Présentation modifiée.',
        'heroImage1' => $upload['json']['imageUrl'],
        'heroImage2' => '',
        'heroImage3' => '',
        'welcomeImage' => '',
        'welcomeSecondaryImage' => '',
        'experienceCuisineImage' => '',
        'experienceRoomImage' => '',
        'experienceTastingImage' => '',
    ];
    $savedSettings = requestApi($baseUrl, '/api/staff/site-settings', 'PUT', $siteSettings, $cashierCookie);
    assertSameValue(200, $savedSettings['status'], 'La caisse doit pouvoir enregistrer les paramètres du site.');
    assertSameValue('Restaurant de test', $savedSettings['json']['restaurantName'] ?? null, 'Le nom du site doit être enregistré.');
    $publicSettings = requestApi($baseUrl, '/api/config');
    assertSameValue('Une table de test.', $publicSettings['json']['heroTitle'] ?? null, 'Les textes administrés doivent être publiés dans la configuration publique.');
    assertSameValue($siteSettings['heroImage1'], $publicSettings['json']['heroImage1'] ?? null, 'Les photos du site doivent être publiées.');

    $invalidSiteSettings = $siteSettings;
    $invalidSiteSettings['heroImage1'] = 'http://example.com/image.jpg';
    assertSameValue(400, requestApi($baseUrl, '/api/staff/site-settings', 'PUT', $invalidSiteSettings, $cashierCookie)['status'], 'Les images du site doivent refuser le HTTP non sécurisé.');

    $waiterCookie = loginAs($baseUrl, 'server', 'test-server', 'test-waiter-password');
    $serverOrder = requestApi($baseUrl, '/api/staff/orders', 'POST', [
        'serviceMode' => 'takeaway',
        'items' => [['menuItemId' => $createdMenuItem['json']['id'], 'quantity' => 1]],
    ], $waiterCookie);
    assertSameValue(201, $serverOrder['status'], 'Le serveur doit pouvoir saisir une commande à la place du client.');
    assertSameValue('server', $serverOrder['json']['source'] ?? null, 'La commande saisie par le serveur doit être identifiée.');
    assertSameValue('accepted', $serverOrder['json']['status'] ?? null, 'La commande saisie par le serveur doit être transmise sans validation client.');

    $customerOrder = requestApi($baseUrl, '/api/orders', 'POST', [
        'serviceMode' => 'dine_in',
        'tableNumber' => '',
        'guestName' => 'Client de test',
        'guestPhone' => '0000000000',
        'items' => [['menuItemId' => $createdMenuItem['json']['id'], 'quantity' => 2]],
    ]);
    assertSameValue(201, $customerOrder['status'], 'Le client doit pouvoir envoyer une commande sans compte : ' . json_encode($customerOrder['json']));
    assertSameValue('pending_validation', $customerOrder['json']['status'] ?? null, 'La commande client doit attendre le serveur.');
    assertSameValue(null, $customerOrder['json']['tableNumber'] ?? null, 'Une table non attribuée doit rester vide.');

    $accepted = requestApi($baseUrl, '/api/orders/' . $customerOrder['json']['id'] . '/accept', 'POST', null, $waiterCookie);
    assertSameValue(200, $accepted['status'], 'Le serveur doit pouvoir valider la commande.');
    assertSameValue('accepted', $accepted['json']['status'] ?? null, 'La commande validée doit être transmise.');

    $kitchenCookie = loginAs($baseUrl, 'kitchen', 'test-kitchen', 'test-kitchen-password');
    $kitchenOrders = requestApi($baseUrl, '/api/staff/orders', 'GET', null, $kitchenCookie);
    assertTrueValue(
        count(array_filter($kitchenOrders['json'], static fn(array $order): bool => $order['id'] === $serverOrder['json']['id'] && $order['status'] === 'accepted')) === 1,
        'La cuisine doit recevoir la commande saisie par le serveur.'
    );
    $preparing = requestApi($baseUrl, '/api/orders/' . $customerOrder['json']['id'] . '/kitchen', 'POST', null, $kitchenCookie);
    assertSameValue('preparing', $preparing['json']['status'] ?? null, 'La cuisine doit pouvoir démarrer la préparation.');
    $readyOrder = requestApi($baseUrl, '/api/orders/' . $customerOrder['json']['id'] . '/kitchen', 'POST', null, $kitchenCookie);
    assertSameValue('ready', $readyOrder['json']['status'] ?? null, 'La cuisine doit pouvoir signaler une commande prête.');

    $invoice = requestApi($baseUrl, '/api/orders/' . $customerOrder['json']['id'] . '/invoice', 'POST', null, $cashierCookie);
    assertSameValue(201, $invoice['status'], 'La caisse doit pouvoir émettre une facture.');
    assertSameValue(2500, $invoice['json']['totalCents'] ?? null, 'Le montant de la facture doit être calculé depuis les prix stockés.');
    $paid = requestApi($baseUrl, '/api/invoices/' . $invoice['json']['id'] . '/pay', 'POST', null, $cashierCookie);
    assertSameValue('paid', $paid['json']['status'] ?? null, 'La caisse doit pouvoir enregistrer le règlement.');
    echo "OK - parcours commande, serveur, cuisine et caisse\n";

    $tomorrow = new DateTimeImmutable('tomorrow', new DateTimeZone('UTC'));
    $reservation = requestApi($baseUrl, '/api/reservations', 'POST', [
        'guestName' => 'Client de test',
        'guestPhone' => '0000000000',
        'date' => $tomorrow->format('Y-m-d'),
        'time' => '19:00',
        'guests' => 2,
    ]);
    assertSameValue(201, $reservation['status'], 'Le client doit pouvoir demander une réservation.');
    $reservations = requestApi($baseUrl, '/api/staff/reservations', 'GET', null, $cashierCookie);
    assertSameValue('pending', $reservations['json'][0]['status'] ?? null, 'La caisse doit recevoir les réservations en attente.');
    $confirmed = requestApi($baseUrl, '/api/reservations/' . $reservation['json']['id'], 'PATCH', ['status' => 'confirmed'], $cashierCookie);
    assertSameValue('confirmed', $confirmed['json']['status'] ?? null, 'La caisse doit pouvoir confirmer une réservation.');
    echo "OK - parcours de réservation\n";

    $forbidden = requestApi($baseUrl, '/api/menu', 'POST', [
        'category' => 'plats',
        'name' => 'Plat interdit',
        'description' => 'Test',
        'priceCents' => 100,
        'allergens' => '',
        'imageUrl' => '',
        'available' => true,
    ], $kitchenCookie);
    assertSameValue(403, $forbidden['status'], 'La cuisine ne doit pas pouvoir modifier la carte.');
    assertSameValue(403, requestApi($baseUrl, '/api/staff/site-settings', 'PUT', $siteSettings, $kitchenCookie)['status'], 'Seule la caisse doit pouvoir modifier les paramètres du site.');

    $invalidImage = requestApi($baseUrl, '/api/menu', 'POST', [
        'category' => 'plats',
        'name' => 'Plat de test',
        'description' => 'Description de test',
        'ingredients' => '',
        'priceCents' => 1250,
        'allergens' => '',
        'imageUrl' => 'pas-une-url',
        'available' => true,
    ], $cashierCookie);
    assertSameValue(400, $invalidImage['status'], 'Une URL de photo invalide doit être rejetée.');
    assertTrueValue(str_contains($invalidImage['json']['error'] ?? '', 'URL de photo valide'), 'L’erreur de validation de photo doit être explicite.');
    echo "OK - permissions et validation des saisies\n";
} finally {
    proc_terminate($server);
    proc_close($server);
    foreach ([$databasePath, $databasePath . '-shm', $databasePath . '-wal', $logPath] as $file) {
        if (is_file($file)) {
            unlink($file);
        }
    }
    if (is_string($uploadedImagePath) && is_file($uploadedImagePath)) {
        unlink($uploadedImagePath);
    }
    $uploadDirectory = $root . DIRECTORY_SEPARATOR . 'uploads';
    if (is_dir($uploadDirectory) && count(scandir($uploadDirectory) ?: []) === 2) {
        rmdir($uploadDirectory);
    }
    rmdir($temporaryDirectory);
}

echo "Tous les tests PHP sont passés.\n";
