<?php
declare(strict_types=1);

$path = parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH) ?: '/';

if (preg_match('~(^|/)\.~', $path)) {
    http_response_code(404);
    echo 'Not found';
    return true;
}

if (preg_match('~^/api(?:/|$)~', $path)) {
    require __DIR__ . DIRECTORY_SEPARATOR . 'api.php';
    return true;
}

if ($path === '/') {
    return false;
}

$relativePath = ltrim(str_replace(['/', '\\'], DIRECTORY_SEPARATOR, $path), DIRECTORY_SEPARATOR);
$filePath = realpath(__DIR__ . DIRECTORY_SEPARATOR . $relativePath);
$rootPath = realpath(__DIR__);
$allowedExtensions = ['css', 'html', 'ico', 'jpg', 'jpeg', 'js', 'png', 'svg', 'webp', 'woff', 'woff2'];
$extension = strtolower(pathinfo($filePath ?: '', PATHINFO_EXTENSION));

if (
    $filePath !== false &&
    $rootPath !== false &&
    str_starts_with($filePath, $rootPath . DIRECTORY_SEPARATOR) &&
    is_file($filePath) &&
    in_array($extension, $allowedExtensions, true)
) {
    header("Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com data:; img-src 'self' https: data:; connect-src 'self'; form-action 'self'; base-uri 'self'; frame-ancestors 'none'");
    header('Referrer-Policy: strict-origin-when-cross-origin');
    header('X-Content-Type-Options: nosniff');
    header('X-Frame-Options: DENY');
    return false;
}

http_response_code(404);
echo 'Not found';
return true;
