<?php

/*
 * Every new Space starts with the limits of the whole service. A Space reads only its own config file,
 * so a limit that is missing there is a limit that is off.
 */
$app->on('spaces.config.create', function ($config) {

    $types = 'jpg, jpeg, png, gif, webp, svg, pdf, json, csv, txt';
    $size = 2 * 1024 * 1024;

    $config['debug'] = false;
    $config['api.security.ratelimit'] = 120;
    $config['api.security.ratelimit.time'] = 60;
    $config['assets'] = \array_merge($config['assets'] ?? [], ['allowed_uploads' => $types, 'max_upload_size' => $size]);
    $config['buckets'] = ['allowed_uploads' => $types, 'max_upload_size' => $size, 'strict' => true];
    $config['finder.allowed_uploads'] = $types;
    $config['cors'] = ['Access-Control-Allow-Credentials' => 'false'];
});
