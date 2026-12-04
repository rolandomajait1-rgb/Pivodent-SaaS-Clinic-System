<?php

use Illuminate\Support\Facades\Route;
use App\Http\Controllers\DentalWebhookController;
use App\Http\Controllers\PublicRedirectController;
use App\Http\Controllers\WebviewController;

Route::get('/', [PublicRedirectController::class, 'index'])->name('api.root');

// Privacy Policy (required for Facebook App Review)
Route::get('/privacy-policy', [PublicRedirectController::class, 'privacyPolicy'])->name('privacy.policy');

// ─── Facebook Webhook Aliases ──────────────────────────────────────────────
// Facebook Developer Dashboard is configured to POST /webhook
// These aliases handle it directly without needing to change the dashboard.
Route::get('/webhook',  [DentalWebhookController::class, 'verify'])->name('webhook.verify');
Route::post('/webhook', [DentalWebhookController::class, 'handle'])
    ->middleware(['throttle:webhook', 'verify.messenger'])
    ->name('webhook.handle');

// Messenger Webview Routes
Route::get('/webview/calendar/{sessionId}', [WebviewController::class, 'showCalendar'])
    ->middleware('throttle:public-lookup')
    ->name('webview.calendar');
Route::get('/webview/patient/portal/{sessionId}', [WebviewController::class, 'showPatientPortal'])
    ->middleware(['signed', 'throttle:public-lookup'])
    ->name('webview.patient_portal');

// Public Booking Portal Routes (handles /book and /book/{clinicSlug} cleanly)
Route::get('/book', [PublicRedirectController::class, 'bookDefault'])->name('public.booking.default');

Route::get('/book/{clinicSlug}', [PublicRedirectController::class, 'bookClinic'])
    ->where('clinicSlug', '[A-Za-z0-9\-_]+')
    ->name('public.booking');
