<?php
/**
 * Настройки обработчика заявок.
 * На сервере скопируйте этот файл в config.php рядом с ним и поменяйте значения.
 * config.php не хранится в git (см. .gitignore).
 */
return [
    // Куда отправлять заявки (можно несколько адресов)
    'mail_to'   => ['info@gaz-04.ru'],
    // От чьего имени письмо. Лучше ящик на этом же домене — иначе почта может уйти в спам
    'mail_from' => 'ГАЗ-04 сайт <noreply@gaz-04.ru>',

    // Папка для журналов (consents.csv, leads.csv). Закрыта от доступа из браузера (.htaccess).
    // Надёжнее вынести её выше папки сайта, например: dirname(__DIR__, 2) . '/gaz04-data'
    'data_dir'  => dirname(__DIR__) . '/data',

    'timezone'  => 'Europe/Moscow',

    // Редакции документов — пишутся в журнал согласий при каждой заявке.
    // Меняете текст Согласия или Политики — поменяйте дату и здесь, и в build.py.
    'consent_version' => '28.11.2026',
    'consent_url'     => 'https://gaz-04.ru/soglasie-na-obrabotku-personalnyh-dannyh/',
    'policy_version'  => '28.11.2026',
    'policy_url'      => 'https://gaz-04.ru/privacy-policy/',

    // Антиспам
    'min_fill_seconds' => 3,   // быстрее — это бот
    'max_per_10min'    => 5,   // заявок с одного IP
    'salt'             => 'поменяйте-на-случайную-строку',

    'allowed_origins' => ['https://gaz-04.ru', 'https://www.gaz-04.ru'],
    'phone' => '+7 (812) 932-29-04',
];
