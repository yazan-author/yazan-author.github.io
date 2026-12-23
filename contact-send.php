<?php
/**
 * ============================================================
 *  معالج نموذج التواصل — متوافق مع استضافة PHP مشتركة (AwardSpace)
 * ============================================================
 *  - يستقبل POST من نموذج contact.html (fetch / application/x-www-form-urlencoded)
 *  - يتحقق من المدخلات ويعقّمها بـ htmlspecialchars
 *  - يقيّد معدّل الإرسال عبر الجلسة ($_SESSION): رسالة كل 20 ثانية
 *    وبحد أقصى 3 رسائل كل 15 دقيقة
 *  - فخّ للبوتات (حقل website المخفي) + عدّاد زمني (3 ثوانٍ على الأقل)
 *  - الإعدادات الاختيارية في ملف مستقل خارج جذر الموقع:
 *        private/contact-config.php   (مثال: private/contact-config.example.php)
 *    أي على الاستضافة: بجوار public_html وليس داخله.
 *  - يعيد ردود JSON دائماً: { ok: bool, message?: string }
 * ============================================================
 */

declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');
header('X-Content-Type-Options: nosniff');
header('Cache-Control: no-store, no-cache, must-revalidate');
header('Referrer-Policy: strict-origin-when-cross-origin');

/**
 * إرسال رد JSON وإنهاء التنفيذ.
 *
 * @param array<string, mixed> $payload
 */
function respond(int $status, array $payload): void
{
    http_response_code($status);
    echo json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    header('Allow: POST');
    respond(405, ['ok' => false, 'message' => 'طريقة الطلب غير مسموحة.']);
}

/* ---------- الإعدادات الافتراضية + ملف الإعدادات الخارجي ---------- */
$config = [
    'recipient' => 'yazn4business@gmail.com',
    /* يُفضَّل ضبطها إلى بريد على نطاق موقعك (مثل no-reply@yourdomain.com)
       لتحسين فرص وصول الرسائل وعدم اعتبارها بريداً مزعجاً. */
    'from_email' => '',
    'subject_prefix' => 'رسالة من الموقع',
    'min_fill_seconds' => 3,
    'max_message_age_seconds' => 43200, // 12 ساعة
    'min_interval_seconds' => 20,
    'max_per_window' => 3,
    'window_seconds' => 900,            // 15 دقيقة
];

/* ملف الإعدادات يجب أن يكون خارج جذر الموقع العام (خارج public_html/dist) */
$configFile = dirname(__DIR__) . '/private/contact-config.php';
if (is_file($configFile)) {
    $loaded = include $configFile;
    if (is_array($loaded)) {
        $config = array_merge($config, $loaded);
    }
}

/* ---------- التحقق من نفس الأصل (Origin / Referer) ---------- */
/**
 * اسم المضيف الحالي بلا منفذ.
 */
function request_host(): string
{
    $host = strtolower((string) ($_SERVER['HTTP_HOST'] ?? ''));
    $host = preg_replace('/:\d+$/', '', $host);
    return is_string($host) ? $host : '';
}

/**
 * هل يعود الرابط إلى نفس المضيف؟ (الرابط الفارغ مقبول)
 */
function same_origin_or_missing(string $url): bool
{
    if ($url === '') {
        return true;
    }
    $host = parse_url($url, PHP_URL_HOST);
    if (!is_string($host) || $host === '') {
        return false;
    }
    return strtolower($host) === request_host();
}

$origin = (string) ($_SERVER['HTTP_ORIGIN'] ?? '');
$referer = (string) ($_SERVER['HTTP_REFERER'] ?? '');
if (
    ($origin !== '' && !same_origin_or_missing($origin))
    || ($origin === '' && $referer !== '' && !same_origin_or_missing($referer))
) {
    respond(403, ['ok' => false, 'message' => 'تعذّر قبول الطلب من مصدر غير معروف.']);
}

/* ---------- الجلسة وتقييد معدّل الإرسال ---------- */
$https = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off')
    || (($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https')
    || ((int) ($_SERVER['SERVER_PORT'] ?? 0) === 443);

if (session_status() !== PHP_SESSION_ACTIVE) {
    ini_set('session.use_strict_mode', '1');
    ini_set('session.use_only_cookies', '1');
    session_name('yazn_contact');
    session_set_cookie_params([
        'lifetime' => 0,
        'path' => '/',
        'httponly' => true,
        'samesite' => 'Lax',
        'secure' => $https,
    ]);
    session_start();
}

$now = time();
$window = max(60, (int) $config['window_seconds']);
$maxPerWindow = max(1, (int) $config['max_per_window']);
$minInterval = max(0, (int) $config['min_interval_seconds']);

$sends = (isset($_SESSION['contact_sends']) && is_array($_SESSION['contact_sends']))
    ? $_SESSION['contact_sends']
    : [];
$sends = array_values(array_filter($sends, static function ($ts) use ($now, $window): bool {
    return is_int($ts) && ($now - $ts) < $window;
}));
$_SESSION['contact_sends'] = $sends;

if (count($sends) >= $maxPerWindow) {
    $oldest = min($sends);
    header('Retry-After: ' . max(1, $window - ($now - $oldest)));
    respond(429, ['ok' => false, 'message' => 'أرسلت رسائل كثيرة خلال وقت قصير. حاول مرة أخرى بعد قليل.']);
}
if (count($sends) > 0) {
    $last = max($sends);
    if (($now - $last) < $minInterval) {
        header('Retry-After: ' . max(1, $minInterval - ($now - $last)));
        respond(429, ['ok' => false, 'message' => 'تم استلام رسالتك السابقة للتو. انتظر بضع ثوانٍ قبل إرسال رسالة جديدة.']);
    }
}

/* ---------- قراءة المدخلات ---------- */
/**
 * قراءة حقل نصي من POST وتنظيفه من البايتات الصفرية والفراغات الطرفية.
 */
function post_string(string $key): string
{
    $value = $_POST[$key] ?? '';
    if (!is_string($value)) {
        return '';
    }
    return trim(str_replace("\0", '', $value));
}

/**
 * طول النص بعدّ الأحرف (يدعم العربية).
 */
function text_length(string $value): int
{
    return function_exists('mb_strlen') ? (int) mb_strlen($value, 'UTF-8') : strlen($value);
}

/**
 * تعقيم النص قبل وضعه في نص البريد.
 */
function clean_text(string $value): string
{
    return htmlspecialchars($value, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
}

$honeypot = post_string('website');
$startedAtRaw = post_string('startedAt');

/* فخّ البوتات: إن امتلأ الحقل المخفي نردّ بنجاح وهمي بلا إرسال */
if ($honeypot !== '') {
    respond(200, ['ok' => true, 'message' => 'شكرًا لتواصلك.']);
}

/* العدّاد الزمني: يمنع الإرسال الفوري الآلي (أقل من 3 ثوانٍ من فتح الصفحة) */
if (!preg_match('/^\d{10,16}$/', $startedAtRaw)) {
    respond(422, ['ok' => false, 'message' => 'تعذّر التحقق من النموذج. أعد تحميل الصفحة وحاول مجددًا.']);
}
$startedAtMs = (float) $startedAtRaw;
$nowMs = microtime(true) * 1000;
$elapsedMs = $nowMs - $startedAtMs;
$minFillMs = max(0, (int) $config['min_fill_seconds']) * 1000;
$maxAgeMs = max(1, (int) $config['max_message_age_seconds']) * 1000;

if ($elapsedMs < $minFillMs) {
    respond(429, ['ok' => false, 'message' => 'تملأ الحقول على عجل؟ انتظر لحظة ثم أعد الإرسال.']);
}
if ($elapsedMs > $maxAgeMs || $startedAtMs > $nowMs + 60000) {
    respond(422, ['ok' => false, 'message' => 'انتهت صلاحية الصفحة. أعد تحميلها ثم أرسل رسالتك من جديد.']);
}

$name = post_string('name');
$email = post_string('email');
$subject = post_string('subject');
$message = post_string('message');

/* ---------- التحقق الصارم من الحقول (مطابق لتحقق الواجهة) ---------- */
if ($name === '') {
    respond(422, ['ok' => false, 'message' => 'اكتب الاسم أولاً.']);
}
if (!preg_match('//u', $name) || text_length($name) < 2 || text_length($name) > 80) {
    respond(422, ['ok' => false, 'message' => 'الاسم يجب أن يكون بين حرفين و80 حرفاً.']);
}
if (preg_match('/[\r\n]/', $name)) {
    respond(422, ['ok' => false, 'message' => 'الاسم يجب أن يكون في سطر واحد.']);
}

if ($email === '') {
    respond(422, ['ok' => false, 'message' => 'اكتب بريدك الإلكتروني أولاً.']);
}
if (strlen($email) > 254 || preg_match('/[\r\n]/', $email) || filter_var($email, FILTER_VALIDATE_EMAIL) === false) {
    respond(422, ['ok' => false, 'message' => 'صيغة البريد الإلكتروني غير صحيحة — مثال: name@example.com']);
}

if ($subject === '') {
    respond(422, ['ok' => false, 'message' => 'اكتب الموضوع أولاً.']);
}
if (!preg_match('//u', $subject) || text_length($subject) < 2 || text_length($subject) > 120) {
    respond(422, ['ok' => false, 'message' => 'الموضوع يجب أن يكون بين حرفين و120 حرفاً.']);
}
if (preg_match('/[\r\n]/', $subject)) {
    respond(422, ['ok' => false, 'message' => 'الموضوع يجب أن يكون في سطر واحد.']);
}

if ($message === '') {
    respond(422, ['ok' => false, 'message' => 'اكتب نص الرسالة أولاً.']);
}
if (!preg_match('//u', $message) || text_length($message) < 10 || text_length($message) > 2000) {
    respond(422, ['ok' => false, 'message' => 'الرسالة يجب أن تكون بين 10 و2000 حرف.']);
}

/* ---------- تجهيز البريد وإرساله ---------- */
$recipient = trim((string) $config['recipient']);
if ($recipient === '' || filter_var($recipient, FILTER_VALIDATE_EMAIL) === false) {
    error_log('[contact-send] invalid recipient configuration');
    respond(500, ['ok' => false, 'message' => 'تعذّر إرسال الرسالة الآن. يمكنك مراسلتي مباشرة على yazn4business@gmail.com']);
}

$hostForMail = preg_replace('/[^a-z0-9.\-]/', '', request_host());
$fromEmail = trim((string) $config['from_email']);
if ($fromEmail === '' || filter_var($fromEmail, FILTER_VALIDATE_EMAIL) === false || preg_match('/[\r\n]/', $fromEmail)) {
    $fromEmail = 'no-reply@' . (($hostForMail !== null && $hostForMail !== '') ? $hostForMail : 'localhost');
}

$subjectPrefix = str_replace(["\r", "\n"], ' ', (string) $config['subject_prefix']);
$rawSubject = trim($subjectPrefix . ' — ' . $subject);
$encodedSubject = '=?UTF-8?B?' . base64_encode($rawSubject) . '?=';
$encodedSender = '=?UTF-8?B?' . base64_encode('موقع يزن جمال بن عليان') . '?=';

$headers = [
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset=UTF-8',
    'Content-Transfer-Encoding: 8bit',
    'From: ' . $encodedSender . ' <' . $fromEmail . '>',
    'Reply-To: ' . $email,
    'X-Mailer: PHP/' . phpversion(),
];

$source = $origin !== '' ? $origin : $referer;
$body = "رسالة جديدة من نموذج التواصل\n"
    . "------------------------------\n\n"
    . 'الاسم: ' . clean_text($name) . "\n"
    . 'البريد الإلكتروني: ' . clean_text($email) . "\n"
    . 'الموضوع: ' . clean_text($subject) . "\n\n"
    . "الرسالة:\n" . clean_text($message) . "\n\n"
    . "------------------------------\n"
    . 'أُرسلت من: ' . clean_text($source) . "\n"
    . 'الوقت: ' . gmdate('Y-m-d H:i:s') . " UTC\n";

$sent = @mail($recipient, $encodedSubject, $body, implode("\r\n", $headers), '-f' . $fromEmail);

if (!$sent) {
    error_log('[contact-send] mail() failed');
    respond(500, ['ok' => false, 'message' => 'تعذّر إرسال الرسالة الآن. يمكنك مراسلتي مباشرة على yazn4business@gmail.com']);
}

/* تسجيل الإرسال الناجح لتقييد المعدّل في الطلبات التالية */
$sends[] = $now;
$_SESSION['contact_sends'] = array_values($sends);

respond(200, ['ok' => true, 'message' => 'تم إرسال رسالتك بنجاح — شكرًا لتواصلك، سأردّ عليك في أقرب فرصة.']);
