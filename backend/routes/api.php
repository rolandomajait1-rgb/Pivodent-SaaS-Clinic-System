<?php

use Illuminate\Support\Facades\Route;
use App\Http\Controllers\DentalWebhookController;
use App\Http\Controllers\EmailWebhookController;
use App\Http\Controllers\WebviewController;
use App\Http\Controllers\PublicClinicController;
use App\Http\Controllers\DashboardApiController;
use App\Http\Controllers\SuperadminApiController;

// Dental Appointment System - Messenger Webhook (NO auth middleware, must be public)
Route::get('/webhook',  [DentalWebhookController::class, 'verify'])->name('api.webhook.verify');
Route::post('/webhook', [DentalWebhookController::class, 'handle'])
    ->middleware(['throttle:webhook', 'verify.messenger'])
    ->name('api.webhook.handle');

Route::get('/webhook/dental',  [DentalWebhookController::class, 'verify'])->name('dental.webhook.verify');
Route::post('/webhook/dental', [DentalWebhookController::class, 'handle'])
    ->middleware(['throttle:webhook', 'verify.messenger'])
    ->name('dental.webhook.handle');

Route::get('/webhook/messenger',  [DentalWebhookController::class, 'verify'])->name('api.webhook.messenger.verify');
Route::post('/webhook/messenger', [DentalWebhookController::class, 'handle'])
    ->middleware(['throttle:webhook', 'verify.messenger'])
    ->name('api.webhook.messenger.handle');

// Inbound Email Auto-Responder Webhook (Google Apps Script / Cloudflare Email Worker / Mailgun / SendGrid)
Route::post('/webhook/email/{clinicSlug?}', [EmailWebhookController::class, 'handle'])
    ->middleware('throttle:webhook')
    ->name('api.webhook.email.handle');

// Webview API
Route::post('/webview/calendar/submit', [WebviewController::class, 'submitCalendar'])
    ->middleware('throttle:public-booking');

// Public Clinic Booking API
Route::prefix('public/clinics/{clinicSlug}')->group(function () {
    Route::get('/info', [PublicClinicController::class, 'info'])->name('api.public.info');
    Route::get('/services', [PublicClinicController::class, 'services'])->name('api.public.services');
    Route::get('/slots', [PublicClinicController::class, 'slots'])
        ->middleware('throttle:public-lookup')
        ->name('api.public.slots');
    Route::post('/bookings', [PublicClinicController::class, 'bookings'])
        ->middleware('throttle:public-booking')
        ->name('api.public.bookings');
    Route::get('/appointments/lookup', [PublicClinicController::class, 'lookupAppointment'])
        ->middleware('throttle:public-lookup')
        ->name('api.public.appointments.lookup');
    Route::post('/appointments/cancel', [PublicClinicController::class, 'cancelBooking'])
        ->middleware('throttle:public-booking')
        ->name('api.public.appointments.cancel');
    Route::post('/end-conversation', [PublicClinicController::class, 'endConversation'])
        ->middleware('throttle:public-booking')
        ->name('api.public.endConversation');
});

// Clinic Dashboard API
Route::prefix('dashboard')->group(function () {
    // Public auth routes with anti brute-force throttling
    Route::post('/auth/login', [DashboardApiController::class, 'login'])->middleware('throttle:auth-strict');
    Route::post('/auth/register', [DashboardApiController::class, 'register'])->middleware('throttle:auth-strict');
    Route::post('/auth/verify-email', [DashboardApiController::class, 'verifyEmail'])->middleware('throttle:auth-strict');
    Route::post('/auth/resend-verification', [DashboardApiController::class, 'resendVerification'])->middleware('throttle:auth-strict');
    Route::post('/auth/google-login', [DashboardApiController::class, 'googleLogin'])->middleware('throttle:auth-strict');
    Route::post('/auth/forgot-password', [DashboardApiController::class, 'forgotPassword'])->middleware('throttle:auth-strict');
    Route::post('/auth/reset-password', [DashboardApiController::class, 'resetPassword'])->middleware('throttle:auth-strict');
    Route::get('/auth/check-invite', [DashboardApiController::class, 'checkInvite'])->middleware('throttle:auth-strict');
    Route::post('/auth/accept-invite', [DashboardApiController::class, 'acceptInvite'])->middleware('throttle:auth-strict');
    
    // Protected routes - require authentication and active staff/clinic status
    Route::middleware(['auth:sanctum', 'staff.active'])->group(function () {
        Route::get('/auth/me', [DashboardApiController::class, 'me']);
        Route::put('/auth/profile', [DashboardApiController::class, 'updateProfile']);
        Route::put('/auth/password', [DashboardApiController::class, 'changePassword'])->middleware('throttle:auth-strict');
        Route::post('/auth/logout', [DashboardApiController::class, 'logout']);
        Route::get('/overview', [DashboardApiController::class, 'getOverview']);
        Route::get('/analytics', [DashboardApiController::class, 'getAnalytics']);
        Route::get('/appointments', [DashboardApiController::class, 'getAppointments']);
        Route::post('/appointments', [DashboardApiController::class, 'createAppointment']);
        Route::post('/appointments/{id}/status', [DashboardApiController::class, 'updateAppointmentStatus']);
        Route::get('/patients', [DashboardApiController::class, 'getPatients']);
        Route::post('/patients', [DashboardApiController::class, 'createPatient']);
        Route::put('/patients/{id}', [DashboardApiController::class, 'updatePatient']);
        Route::get('/patients/{id}/ehr', [DashboardApiController::class, 'getPatientEhr']);
        Route::post('/patients/{id}/prescriptions', [DashboardApiController::class, 'createPrescription']);
        Route::post('/patients/{id}/soap-notes', [DashboardApiController::class, 'storeSoapNote']);
        Route::get('/settings', [DashboardApiController::class, 'getSettings']);
        Route::post('/settings', [DashboardApiController::class, 'updateSettings']);
        Route::post('/settings/test-email', [DashboardApiController::class, 'testEmailWorkflow'])->middleware('throttle:auth-strict');
        Route::post('/settings/test-email-chatbot', [EmailWebhookController::class, 'simulate'])->middleware('throttle:auth-strict');
        Route::get('/services', [DashboardApiController::class, 'getServices']);
        Route::post('/services', [DashboardApiController::class, 'addService']);
        Route::put('/services/{id}', [DashboardApiController::class, 'updateService']);
        Route::delete('/services/{id}', [DashboardApiController::class, 'deleteService']);

        // Staff & Users routes
        Route::get('/staff', [DashboardApiController::class, 'getStaff']);
        Route::post('/staff', [DashboardApiController::class, 'createStaff']);
        Route::put('/staff/{id}', [DashboardApiController::class, 'updateStaff']);
        Route::delete('/staff/{id}', [DashboardApiController::class, 'deleteStaff']);

        // Notifications routes
        Route::get('/notifications', [DashboardApiController::class, 'getNotifications']);
        Route::post('/notifications/read-all', [DashboardApiController::class, 'markAllNotificationsRead']);
        Route::post('/notifications/{id}/read', [DashboardApiController::class, 'markNotificationRead']);
        Route::delete('/notifications', [DashboardApiController::class, 'clearNotifications']);

        // Dynamic Messenger / Patient Inbox routes
        Route::get('/inbox', [DashboardApiController::class, 'getInboxConversations']);
        Route::post('/inbox/reply', [DashboardApiController::class, 'sendInboxReply']);
        Route::post('/inbox/status', [DashboardApiController::class, 'updateInboxConversationStatus']);

        // Facebook Integration Routes
        Route::prefix('facebook')->group(function () {
            Route::get('/auth-url', [DashboardApiController::class, 'getFacebookAuthUrl']);
            Route::post('/callback', [DashboardApiController::class, 'handleFacebookCallback']);
            Route::post('/connect', [DashboardApiController::class, 'connectFacebookPage']);
            Route::post('/disconnect', [DashboardApiController::class, 'disconnectFacebookPage']);
            Route::get('/page-details', [DashboardApiController::class, 'getFacebookPageDetails']);
            Route::post('/validate-token', [DashboardApiController::class, 'validateFacebookToken']);
            Route::post('/test-webhook', [DashboardApiController::class, 'testFacebookWebhook']);
        });

        // Subscription & Plan routes
        Route::get('/subscription', [DashboardApiController::class, 'getSubscription']);
        Route::post('/subscription/change-plan', [DashboardApiController::class, 'changePlan']);

        // Platform Announcements (broadcasted by Superadmin)
        Route::get('/announcements', [DashboardApiController::class, 'getActiveAnnouncements']);
    });
});

// Superadmin Portal API Routes
Route::prefix('superadmin')->group(function () {
    Route::post('/auth/login', [SuperadminApiController::class, 'login'])->middleware('throttle:auth-strict');
    Route::post('/auth/forgot-password', [SuperadminApiController::class, 'forgotPassword'])->middleware('throttle:auth-strict');
    Route::post('/auth/reset-password', [SuperadminApiController::class, 'resetPassword'])->middleware('throttle:auth-strict');

    Route::middleware(['auth:sanctum', 'superadmin'])->group(function () {
        Route::post('/auth/logout', [SuperadminApiController::class, 'logout']);
        Route::put('/auth/profile', [SuperadminApiController::class, 'updateProfile']);
        Route::put('/auth/password', [SuperadminApiController::class, 'changePassword'])->middleware('throttle:auth-strict');
        Route::get('/auth/sessions', [SuperadminApiController::class, 'getSessions']);
        Route::delete('/auth/sessions', [SuperadminApiController::class, 'revokeAllSessions']);
        Route::delete('/auth/sessions/{tokenId}', [SuperadminApiController::class, 'revokeSession']);
        Route::get('/stats', [SuperadminApiController::class, 'getStats']);
        Route::get('/clinics', [SuperadminApiController::class, 'getClinics']);
        Route::post('/clinics/expire-trials', [SuperadminApiController::class, 'expireTrialsNow']);
        Route::post('/clinics/{id}/status', [SuperadminApiController::class, 'updateClinicStatus']);
        Route::post('/clinics/{id}/subscription', [SuperadminApiController::class, 'updateClinicSubscription']);
        Route::post('/clinics/{id}/owner/reset-password', [SuperadminApiController::class, 'sendOwnerPasswordReset']);
        Route::post('/clinics/{id}/owner/verify', [SuperadminApiController::class, 'verifyOwnerAccount']);
        Route::get('/pending-applications', [SuperadminApiController::class, 'getPendingApplications']);
        Route::post('/applications/{id}/approve', [SuperadminApiController::class, 'approveApplication']);
        Route::post('/applications/{id}/reject', [SuperadminApiController::class, 'rejectApplication']);
        Route::get('/activity-logs', [SuperadminApiController::class, 'getActivityLogs']);
        Route::get('/activity-logs/export', [SuperadminApiController::class, 'exportActivityLogs']);

        Route::get('/plans', [SuperadminApiController::class, 'getPlans']);
        Route::post('/plans', [SuperadminApiController::class, 'savePlan']);
        Route::delete('/plans/{id}', [SuperadminApiController::class, 'deletePlan']);

        Route::get('/admins', [SuperadminApiController::class, 'getSuperadmins']);
        Route::post('/admins', [SuperadminApiController::class, 'createSuperadmin']);
        Route::delete('/admins/{id}', [SuperadminApiController::class, 'deleteSuperadmin']);

        Route::get('/announcements', [SuperadminApiController::class, 'getAnnouncements']);
        Route::post('/announcements', [SuperadminApiController::class, 'saveAnnouncement']);
        Route::post('/announcements/{id}/toggle', [SuperadminApiController::class, 'toggleAnnouncement']);
        Route::delete('/announcements/{id}', [SuperadminApiController::class, 'deleteAnnouncement']);
    });
});

// Secret-protected external cron trigger for hosts without a built-in cron runner (e.g. Render Free Web Service)
Route::post('/system/cron', [SuperadminApiController::class, 'runScheduledCron'])
    ->middleware('throttle:auth-strict');
