<?php

return [

    /*
    |--------------------------------------------------------------------------
    | Third Party Services
    |--------------------------------------------------------------------------
    |
    | This file is for storing the credentials for third party services such
    | as Mailgun, Postmark, AWS and more. This file provides the de facto
    | location for this type of information, allowing packages to have
    | a conventional file to locate the various service credentials.
    |
    */

    'postmark' => [
        'key' => env('POSTMARK_API_KEY'),
    ],

    'resend' => [
        'key' => env('RESEND_API_KEY'),
    ],

    'brevo' => [
        'api_key' => env('BREVO_API_KEY'),
    ],

    'ses' => [
        'key' => env('AWS_ACCESS_KEY_ID'),
        'secret' => env('AWS_SECRET_ACCESS_KEY'),
        'region' => env('AWS_DEFAULT_REGION', 'us-east-1'),
    ],

    'slack' => [
        'notifications' => [
            'bot_user_oauth_token' => env('SLACK_BOT_USER_OAUTH_TOKEN'),
            'channel' => env('SLACK_BOT_USER_DEFAULT_CHANNEL'),
        ],
    ],

    'messenger' => [
        'verify_token'       => env('MESSENGER_VERIFY_TOKEN'),
        'page_access_token'  => env('MESSENGER_PAGE_ACCESS_TOKEN'),
    ],

    'facebook' => [
        'webhook_verify_token' => env('MESSENGER_VERIFY_TOKEN'),
        'page_access_token'    => env('MESSENGER_PAGE_ACCESS_TOKEN'),
        'app_id'               => env('FACEBOOK_APP_ID'),
        'app_secret'           => env('FACEBOOK_APP_SECRET'),
        'redirect_uri'         => env('FACEBOOK_REDIRECT_URI', 'http://localhost:3000/dashboard/settings'),
    ],

    'wit_ai' => [
        'server_token' => env('WIT_AI_SERVER_TOKEN'),
    ],

    'google' => [
        'client_id' => (static function () {
            $configured = trim((string) env('GOOGLE_CLIENT_ID', ''));
            $legacy = '587448436248-uqhrje8g096lj7qaq9qo6ct995vvog4b.apps.googleusercontent.com';
            $default = '1094329747088-mk0nl6jnf893vm2k95ou65u4rkac36mn.apps.googleusercontent.com';

            if ($configured !== '' && $configured !== $legacy) {
                return $configured;
            }

            return env('APP_ENV') === 'production' ? $default : $configured;
        })(),
        'client_secret' => env('GOOGLE_CLIENT_SECRET'),
        'redirect_uri' => env('GOOGLE_REDIRECT_URI', 'http://localhost:5173/'),
        'service_account_json' => env('GOOGLE_SERVICE_ACCOUNT_JSON'),
    ],

    'cron' => [
        'secret' => env('CRON_SECRET'),
    ],

    'superadmin' => [
        'name' => env('SUPERADMIN_NAME', 'Pivodent Superadmin'),
        'email' => env('SUPERADMIN_EMAIL'),
        'password' => env('SUPERADMIN_PASSWORD'),
    ],

];
