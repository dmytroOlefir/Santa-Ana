<?php
/**
 * Quote request handler for the contact forms.
 *
 * Spam defences (no third-party services):
 *   1. POST only, and the Origin/Referer must be this site.
 *   2. Honeypot field "website" must stay empty. Bots that fill it get a fake success.
 *   3. Timing: the form must have been open for at least MIN_SECONDS (set by main.js).
 *   4. Rate limit: at most RATE_LIMIT submissions per IP per RATE_WINDOW seconds.
 *   5. Strict validation of every field, and a cap on links in the free-text fields.
 */

declare(strict_types=1);

// ---- Configuration -------------------------------------------------------

const RECIPIENT     = 'team@santaanamobileautoglass.com'; // Client's inbox for quote requests
const SITE_HOST     = 'santaanamobileautoglass.com'; // Hostname of the live site
const MIN_SECONDS   = 3;
const MAX_FORM_AGE  = 7200;
const RATE_LIMIT    = 5;
const RATE_WINDOW   = 3600;
const MAX_LINKS     = 1;

const SERVICES = [
    'Windshield repair',
    'Windshield replacement',
    'Side or rear window',
    'ADAS calibration',
    'Tesla, RV, or semi-truck glass',
    'Other',
];

// ---- Helpers -------------------------------------------------------------

function respond(int $status, array $body): void {
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    header('X-Content-Type-Options: nosniff');
    echo json_encode($body);
    exit;
}

function clean(string $value, int $max): string {
    $value = preg_replace('/[\x00-\x1F\x7F]/u', ' ', $value) ?? '';
    $value = trim($value);
    return mb_substr($value, 0, $max);
}

function client_ip(): string {
    // Proxies append the address they received the request from, so the last entry is the
    // one the proxy saw. The first entry is whatever the client sent, so it can be forged.
    $forwarded = $_SERVER['HTTP_X_FORWARDED_FOR'] ?? '';
    if ($forwarded !== '') {
        $parts = explode(',', $forwarded);
        $last = trim((string) end($parts));
        if (filter_var($last, FILTER_VALIDATE_IP)) return $last;
    }
    return $_SERVER['REMOTE_ADDR'] ?? '0.0.0.0';
}

function rate_limited(string $ip): bool {
    $dir = sys_get_temp_dir() . '/quote-rate';
    if (!is_dir($dir) && !@mkdir($dir, 0700, true)) return false;
    $file = $dir . '/' . hash('sha256', $ip) . '.json';
    $now = time();
    $stamps = [];
    if (is_file($file)) {
        $decoded = json_decode((string) file_get_contents($file), true);
        if (is_array($decoded)) {
            $stamps = array_values(array_filter($decoded, fn($t) => is_int($t) && $t > $now - RATE_WINDOW));
        }
    }
    if (count($stamps) >= RATE_LIMIT) return true;
    $stamps[] = $now;
    @file_put_contents($file, json_encode($stamps), LOCK_EX);
    return false;
}

// ---- Request checks ------------------------------------------------------

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    respond(405, ['ok' => false, 'error' => 'Method not allowed.']);
}

$allowedHosts = [SITE_HOST, 'www.' . SITE_HOST];
$origin = $_SERVER['HTTP_ORIGIN'] ?? '';
$referer = $_SERVER['HTTP_REFERER'] ?? '';
$sourceOk = ($origin !== '' && in_array(parse_url($origin, PHP_URL_HOST), $allowedHosts, true))
         || ($origin === '' && in_array(parse_url($referer, PHP_URL_HOST), $allowedHosts, true));
if (!$sourceOk) {
    respond(403, ['ok' => false, 'error' => 'This request could not be verified. Please call us instead.']);
}

if (RECIPIENT === 'CHANGE-ME@example.com') {
    respond(500, ['ok' => false, 'error' => 'The form is not configured yet. Please call us instead.']);
}

// Honeypot: real visitors never see or fill this field.
if (trim((string) ($_POST['website'] ?? '')) !== '') {
    respond(200, ['ok' => true]);
}

// Timing: the form must have been open for a human-plausible amount of time.
$started = (int) ($_POST['started'] ?? 0);
$nowMs = (int) round(microtime(true) * 1000);
$ageSeconds = ($nowMs - $started) / 1000;
if ($started <= 0 || $ageSeconds < MIN_SECONDS || $ageSeconds > MAX_FORM_AGE) {
    respond(422, ['ok' => false, 'error' => 'Please wait a moment and try again.']);
}

$ip = client_ip();
if (rate_limited($ip)) {
    respond(429, ['ok' => false, 'error' => 'Too many requests. Please call us at (714) 515-4284.']);
}

// ---- Validate fields -----------------------------------------------------

$name    = clean((string) ($_POST['name'] ?? ''), 100);
$phone   = clean((string) ($_POST['phone'] ?? ''), 30);
$email   = clean((string) ($_POST['email'] ?? ''), 254);
$service = clean((string) ($_POST['service'] ?? ''), 100);
$vehicle = trim(preg_replace('/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/u', '', (string) ($_POST['vehicle'] ?? '')) ?? '');
$vehicle = mb_substr($vehicle, 0, 1000);

$errors = [];
if (mb_strlen($name) < 2) $errors[] = 'Please enter your name.';
// US numbers only: 10 digits, or 11 digits starting with 1. Letters and other symbols are rejected.
$digits = preg_replace('/\D/', '', $phone) ?? '';
$validDigits = strlen($digits) === 10 || (strlen($digits) === 11 && $digits[0] === '1');
if (!$validDigits || !preg_match('/^\+?1?[\s().\-]*[0-9][0-9\s().\-]*$/', $phone)) {
    $errors[] = 'Please enter a valid phone number.';
}
if ($email !== '' && !filter_var($email, FILTER_VALIDATE_EMAIL)) $errors[] = 'Please enter a valid email address.';
if (!in_array($service, SERVICES, true)) $errors[] = 'Please choose a service.';
if (mb_strlen($vehicle) < 5) $errors[] = 'Please describe your vehicle and the damage.';

// Spam heuristic: a quote request rarely needs more than one link.
$linkCount = preg_match_all('#(https?://|www\.)#i', $name . ' ' . $vehicle . ' ' . $email);
if ($linkCount > MAX_LINKS) $errors[] = 'Please remove links from your message.';

if ($errors) {
    respond(422, ['ok' => false, 'error' => implode(' ', $errors)]);
}

// ---- Send ----------------------------------------------------------------

$subject = 'New quote request: ' . $service;
$body = implode("\n", [
    'A new quote request came in from the website.',
    '',
    'Name:    ' . $name,
    'Phone:   ' . $phone,
    'Email:   ' . ($email !== '' ? $email : '(not provided)'),
    'Service: ' . $service,
    '',
    'Vehicle and damage:',
    $vehicle,
    '',
    'Submitted: ' . gmdate('Y-m-d H:i') . ' UTC',
]);

$headers = [
    'From: Website <no-reply@' . SITE_HOST . '>',
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset=UTF-8',
];
if ($email !== '') $headers[] = 'Reply-To: ' . $email;

$sent = mail(RECIPIENT, '=?UTF-8?B?' . base64_encode($subject) . '?=', $body, implode("\r\n", $headers));

if (!$sent) {
    respond(500, ['ok' => false, 'error' => 'We could not send your request. Please call us at (714) 515-4284.']);
}

respond(200, ['ok' => true]);
