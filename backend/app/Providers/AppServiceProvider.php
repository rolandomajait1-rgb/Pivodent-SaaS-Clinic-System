<?php

namespace App\Providers;

use Illuminate\Support\ServiceProvider;
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Http\Request;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        //
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        // Rate limit para sa Messenger Webhook (100 requests per minute)
        RateLimiter::for('webhook', function (Request $request) {
            return Limit::perMinute(100)->by($request->ip());
        });

        // Strict rate limit para sa staff login iwas brute-force (5 requests per minute)
        RateLimiter::for('login', function (Request $request) {
            return Limit::perMinute(5)->by($request->ip());
        });

        // Strict rate limit para sa login & password reset laban sa brute-force (5 attempts per minute per endpoint)
        RateLimiter::for('auth-strict', function (Request $request) {
            return Limit::perMinute(5)->by($request->ip() . '|' . $request->path());
        });

        // Anti-DoS rate limit para sa public booking at cancellation (20 requests per minute)
        RateLimiter::for('public-booking', function (Request $request) {
            return Limit::perMinute(20)->by($request->ip());
        });

        // Anti-scraping rate limit para sa appointment lookup (10 requests per minute)
        RateLimiter::for('public-lookup', function (Request $request) {
            return Limit::perMinute(10)->by($request->ip());
        });

        // ── AuthGates for Granular RBAC (WBS Module 2.0) ──
        \Illuminate\Support\Facades\Gate::define('manage-clinic-settings', function ($user) {
            return method_exists($user, 'isAdmin') ? $user->isAdmin() : false;
        });

        \Illuminate\Support\Facades\Gate::define('manage-subscription', function ($user) {
            if (method_exists($user, 'isOwner')) {
                return $user->isOwner();
            }
            return strtolower($user->role ?? '') === 'owner';
        });

        \Illuminate\Support\Facades\Gate::define('manage-inbox', function ($user) {
            $role = strtolower($user->role ?? '');
            return in_array($role, ['owner', 'admin', 'restricted']);
        });

        \Illuminate\Support\Facades\Gate::define('manage-staff', function ($user) {
            return method_exists($user, 'isAdmin') ? $user->isAdmin() : false;
        });

        \Illuminate\Support\Facades\Gate::define('manage-prescriptions', function ($user) {
            $role = strtolower($user->role ?? '');
            $title = strtolower((string) ($user->permissions['role_title'] ?? ''));
            return in_array($role, ['doctor', 'dentist'], true)
                || str_contains($title, 'dentist')
                || str_contains($title, 'doctor');
        });

        \Illuminate\Support\Facades\Gate::define('manage-soap-notes', function ($user) {
            $role = strtolower($user->role ?? '');
            $title = strtolower((string) ($user->permissions['role_title'] ?? ''));
            return in_array($role, ['doctor', 'dentist'], true)
                || str_contains($title, 'dentist')
                || str_contains($title, 'doctor');
        });

        \Illuminate\Support\Facades\Gate::define('view-patient-records', function ($user) {
            return !empty($user);
        });

        \Illuminate\Support\Facades\Gate::define('view-analytics', function ($user) {
            $role = strtolower($user->role ?? '');
            return in_array($role, ['owner', 'admin', 'restricted']);
        });

        \Illuminate\Support\Facades\Gate::define('view-revenue', function ($user) {
            $role = strtolower($user->role ?? '');
            if (in_array($role, ['doctor', 'dentist'])) {
                return false;
            }
            if (is_array($user->permissions ?? null) && in_array('hide_revenue', $user->permissions, true)) {
                return false;
            }
            return in_array($role, ['owner', 'admin', 'restricted', 'staff', 'assistant', 'receptionist']);
        });
    }
}
