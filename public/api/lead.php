<?php
/**
 * ГАЗ-04 — приём заявок со всех форм сайта и из калькулятора.
 *
 * Что делает:
 *  1. Отсекает спам (скрытое поле-ловушка + слишком быстрая отправка + лимит по IP).
 *  2. Проверяет согласие на обработку ПДн — БЕЗ галочки заявка не принимается (ТЗ п. 2.2).
 *  3. Пишет журнал согласий в data/consents.csv (ТЗ п. 2.3) и саму заявку в data/leads.csv.
 *  4. Отправляет письмо на почту из config.php.
 *
 * Отвечает JSON: {"ok":true} или {"ok":false,"error":"..."}.
 * Требует PHP 7.4+. Никаких внешних сервисов и библиотек.
 */
declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');
header('X-Content-Type-Options: nosniff');
header('Cache-Control: no-store');

$configFile = __DIR__ . '/config.php';
if (!is_file($configFile)) {
    $configFile = __DIR__ . '/config.example.php';
}
$cfg = require $configFile;

date_default_timezone_set($cfg['timezone'] ?? 'Europe/Moscow');

function reply(int $code, array $body): void
{
    http_response_code($code);
    echo json_encode($body, JSON_UNESCAPED_UNICODE);
    exit;
}

function field(string $key, int $max = 200): string
{
    $v = isset($_POST[$key]) && is_string($_POST[$key]) ? $_POST[$key] : '';
    $v = trim(preg_replace('/[\x00-\x1F\x7F]+/u', ' ', $v) ?? '');
    return mb_substr($v, 0, $max);
}

/** Защита от CSV-инъекций: ячейки, начинающиеся с = + - @, Excel воспринял бы как формулу. */
function csvSafe(string $v): string
{
    return preg_match('/^[=+\-@\t\r]/', $v) ? "'" . $v : $v;
}

function appendCsv(string $file, array $header, array $row): bool
{
    $dir = dirname($file);
    if (!is_dir($dir) && !mkdir($dir, 0750, true)) {
        return false;
    }
    $isNew = !is_file($file);
    $fh = fopen($file, 'ab');
    if (!$fh) {
        return false;
    }
    flock($fh, LOCK_EX);
    if ($isNew) {
        fwrite($fh, "\xEF\xBB\xBF"); // BOM — чтобы Excel открыл кириллицу без «кракозябр»
        fputcsv($fh, $header, ';');
    }
    fputcsv($fh, array_map('csvSafe', $row), ';');
    fflush($fh);
    flock($fh, LOCK_UN);
    fclose($fh);
    return true;
}

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    reply(405, ['ok' => false, 'error' => 'Метод не поддерживается']);
}

// Запросы только с нашего сайта
$origin = $_SERVER['HTTP_ORIGIN'] ?? '';
if ($origin !== '' && !in_array($origin, $cfg['allowed_origins'], true)) {
    reply(403, ['ok' => false, 'error' => 'Запрос отклонён']);
}

$ip = $_SERVER['REMOTE_ADDR'] ?? '';
$ua = mb_substr((string)($_SERVER['HTTP_USER_AGENT'] ?? ''), 0, 400);
$dataDir = rtrim($cfg['data_dir'], '/');

// --- Антиспам: поле-ловушка и время заполнения. Боту отвечаем «ок», но ничего не сохраняем.
$ts = (int)field('ts', 20);
if (field('website') !== '' || ($ts > 0 && time() - $ts < (int)$cfg['min_fill_seconds'])) {
    reply(200, ['ok' => true]);
}

// --- Лимит: не больше N заявок с одного IP за 10 минут
$rateFile = $dataDir . '/ratelimit.json';
$now = time();
$rate = is_file($rateFile) ? (json_decode((string)file_get_contents($rateFile), true) ?: []) : [];
foreach ($rate as $k => $times) {
    $rate[$k] = array_values(array_filter((array)$times, fn($t) => $now - (int)$t < 600));
    if (!$rate[$k]) unset($rate[$k]);
}
$ipKey = hash('sha256', $ip . ($cfg['salt'] ?? ''));
if (count($rate[$ipKey] ?? []) >= (int)$cfg['max_per_10min']) {
    reply(429, ['ok' => false, 'error' => 'Слишком много заявок подряд. Позвоните нам: ' . $cfg['phone']]);
}

// --- Данные формы
$formId   = preg_replace('/[^a-z0-9_-]/i', '', field('form_id', 40)) ?: 'unknown';
$formName = field('form_name', 120);
$pageUrl  = field('page_url', 500);
$name     = field('name', 80);
$phoneRaw = field('phone', 40);
$digits   = preg_replace('/\D/', '', $phoneRaw) ?? '';
$consent  = field('pdn_consent', 5) === '1';

// Согласие обязательно (проверка на сервере — даже если обойти проверку в браузере)
if (!$consent) {
    reply(422, ['ok' => false, 'error' => 'Без согласия на обработку персональных данных заявку принять нельзя. Отметьте галочку.']);
}
if ($name === '') {
    reply(422, ['ok' => false, 'error' => 'Укажите, как к вам обращаться.']);
}
if (strlen($digits) !== 11 || !in_array($digits[0], ['7', '8'], true)) {
    reply(422, ['ok' => false, 'error' => 'Укажите номер телефона полностью: +7 и 10 цифр.']);
}
$phone = '+7 (' . substr($digits, 1, 3) . ') ' . substr($digits, 4, 3) . '-' . substr($digits, 7, 2) . '-' . substr($digits, 9, 2);

// Калькулятор: дополнительные поля
$calc = '';
if ($formId === 'calc') {
    $parts = [
        'Район' => field('rayon_name', 80) ?: '—',
        'Проект' => field('project', 10) === '0' ? 'есть' : 'нет',
        'Оборудование' => implode(', ', array_filter([
            field('stove', 10) !== '' ? 'плита' : '',
            field('boiler', 10) !== '' ? 'котёл' : '',
        ])) ?: '—',
        'Давление' => field('davl', 10) === '0' ? 'низкое' : 'среднее/высокое',
        'Предварительная стоимость' => number_format((int)field('calc_total', 12), 0, ',', ' ') . ' ₽',
    ];
    foreach ($parts as $k => $v) {
        $calc .= "$k: $v\n";
    }
}

$when = new DateTimeImmutable('now');
$stamp = $when->format('Y-m-d H:i:s P') . ' ' . $when->getTimezone()->getName();

// --- 1. Журнал согласий (ТЗ п. 2.3) — пишем ДО отправки письма
$logged = appendCsv(
    $dataDir . '/consents.csv',
    ['datetime', 'ip', 'user_agent', 'page_url', 'form_id', 'form_name', 'pdn_consent', 'consent_version', 'consent_url', 'policy_version', 'policy_url'],
    [$stamp, $ip, $ua, $pageUrl, $formId, $formName, 'true', $cfg['consent_version'], $cfg['consent_url'], $cfg['policy_version'], $cfg['policy_url']]
);
if (!$logged) {
    // Без записи согласия заявку не принимаем — иначе нечем подтвердить согласие
    error_log('gaz04 lead: cannot write consents.csv in ' . $dataDir);
    reply(500, ['ok' => false, 'error' => 'Ошибка на сервере. Позвоните нам: ' . $cfg['phone']]);
}

// --- 2. Сама заявка (резервная копия на случай, если письмо не дойдёт)
appendCsv(
    $dataDir . '/leads.csv',
    ['datetime', 'form_id', 'form_name', 'name', 'phone', 'page_url', 'details'],
    // «8 (…)» вместо «+7 (…)»: Excel принял бы ведущий «+» за формулу
    [$stamp, $formId, $formName, $name, '8' . substr($phone, 2), $pageUrl, trim(str_replace("\n", '; ', $calc))]
);

$rate[$ipKey][] = $now;
@file_put_contents($rateFile, json_encode($rate), LOCK_EX);

// --- 3. Письмо
$subject = 'Заявка с сайта gaz-04.ru — ' . ($formName ?: $formId);
$body = "Новая заявка с сайта\n\n"
    . "Имя: $name\n"
    . "Телефон: $phone\n"
    . "Форма: $formName ($formId)\n"
    . "Страница: $pageUrl\n"
    . "Время: $stamp\n"
    . ($calc !== '' ? "\nКалькулятор:\n$calc" : '')
    . "\nСогласие на обработку ПДн: дано (редакция {$cfg['consent_version']})\n";

$smtp = $cfg['smtp'] ?? [];
if (!empty($smtp['user']) && !empty($smtp['pass'])) {
    // Почта домена на mail.ru (SPF пускает только серверы mail.ru) — шлём через их SMTP
    $err = smtpSend($smtp, $cfg['mail_to'], $subject, $body);
    $sent = $err === '';
    if (!$sent) {
        error_log('gaz04 lead: SMTP failed: ' . $err);
    }
} else {
    $headers = [
        'From: ' . $cfg['mail_from'],
        'Reply-To: ' . $cfg['mail_from'],
        'MIME-Version: 1.0',
        'Content-Type: text/plain; charset=UTF-8',
        'Content-Transfer-Encoding: 8bit',
    ];
    $sent = @mail(
        implode(',', $cfg['mail_to']),
        '=?UTF-8?B?' . base64_encode($subject) . '?=',
        $body,
        implode("\r\n", $headers)
    );
    if (!$sent) {
        error_log('gaz04 lead: mail() failed');
    }
}
// Заявка уже сохранена в leads.csv — даже если письмо не ушло, клиенту показываем успех
appendCsv($dataDir . '/mail.log.csv', ['datetime', 'form_id', 'sent', 'error'],
    [$stamp, $formId, $sent ? 'yes' : 'no', $sent ? '' : ($err ?? 'mail() failed')]);

reply(200, ['ok' => true]);

/**
 * Минимальный SMTP-клиент (SSL, AUTH LOGIN) без сторонних библиотек.
 * Возвращает '' при успехе или текст ошибки.
 */
function smtpSend(array $s, array $to, string $subject, string $body): string
{
    $host = $s['host'] ?? 'smtp.mail.ru';
    $port = (int)($s['port'] ?? 465);
    $ctx = stream_context_create(['ssl' => ['verify_peer' => true, 'verify_peer_name' => true]]);
    $fp = @stream_socket_client("ssl://$host:$port", $errno, $errstr, 15, STREAM_CLIENT_CONNECT, $ctx);
    if (!$fp) {
        return "connect $host:$port: $errstr ($errno)";
    }
    stream_set_timeout($fp, 15);
    $read = function () use ($fp): string {
        $data = '';
        while (($line = fgets($fp, 515)) !== false) {
            $data .= $line;
            if (isset($line[3]) && $line[3] === ' ') {
                break;
            }
        }
        return $data;
    };
    $cmd = function (string $c, array $ok) use ($fp, $read): string {
        if ($c !== '') {
            fwrite($fp, $c . "\r\n");
        }
        $r = $read();
        $code = (int)substr($r, 0, 3);
        return in_array($code, $ok, true) ? '' : trim(($c !== '' ? explode(' ', $c)[0] . ': ' : '') . $r);
    };
    $from = $s['user'];
    $steps = [
        ['', [220]],
        ['EHLO gaz-04.ru', [250]],
        ['AUTH LOGIN', [334]],
        [base64_encode($from), [334]],
        [base64_encode($s['pass']), [235]],
        ["MAIL FROM:<$from>", [250]],
    ];
    foreach ($to as $rcpt) {
        $steps[] = ['RCPT TO:<' . $rcpt . '>', [250, 251]];
    }
    $steps[] = ['DATA', [354]];
    foreach ($steps as [$c, $ok]) {
        if (($e = $cmd($c, $ok)) !== '') {
            fclose($fp);
            return $c === base64_encode($s['pass']) ? 'AUTH: неверный логин или пароль приложения' : $e;
        }
    }
    $name = $s['from_name'] ?? 'Сайт ГАЗ-04';
    $msg = implode("\r\n", [
        'From: =?UTF-8?B?' . base64_encode($name) . "?= <$from>",
        'To: ' . implode(', ', $to),
        'Subject: =?UTF-8?B?' . base64_encode($subject) . '?=',
        'Date: ' . date('r'),
        'Message-ID: <' . bin2hex(random_bytes(8)) . '@gaz-04.ru>',
        'MIME-Version: 1.0',
        'Content-Type: text/plain; charset=UTF-8',
        'Content-Transfer-Encoding: base64',
        '',
        rtrim(chunk_split(base64_encode($body), 76, "\r\n")),
    ]);
    fwrite($fp, $msg . "\r\n.\r\n");
    if (($e = $cmd('', [250])) !== '') {
        fclose($fp);
        return 'DATA: ' . $e;
    }
    $cmd('QUIT', [221]);
    fclose($fp);
    return '';
}
