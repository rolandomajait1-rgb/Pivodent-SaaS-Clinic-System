<?php

use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        api: __DIR__.'/../routes/api.php',
        commands: __DIR__.'/../routes/console.php',
        health: '/up',
    )
    ->withMiddleware(function (Middleware $middleware): void {
        // Trust Render / reverse-proxy headers (X-Forwarded-For, X-Forwarded-Proto, X-Forwarded-Host)
        // so rate limiters, audit log IPs, and HTTPS URL generation use the real client metadata.
        $middleware->trustProxies(at: '*');

        $middleware->append(\App\Http\Middleware\SecurityHeaders::class);
        $middleware->append(\App\Http\Middleware\TenantMiddleware::class);
        $middleware->alias([
            'verify.messenger' => \App\Http\Middleware\VerifyMessengerSignature::class,
            'superadmin' => \App\Http\Middleware\EnsureUserIsSuperadmin::class,
            'staff.active' => \App\Http\Middleware\EnsureStaffIsActive::class,
        ]);
        $middleware->preventRequestForgery(except: [
            'webhook',
            'api/webhook',
            'api/webhook/messenger',
            'api/webhook/dental',
            'api/webhook/email',
            'api/webhook/email/*',
        ]);
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        $exceptions->shouldRenderJsonWhen(function ($request, \Throwable $e) {
            return $request->is('api/*') || $request->expectsJson();
        });

        // Never expose raw SQL queries, database paths, or internal stack traces to API clients
        $exceptions->render(function (\Illuminate\Database\QueryException $e, $request) {
            if ($request->is('api/*') || $request->expectsJson()) {
                \Illuminate\Support\Facades\Log::error('Database query error', [
                    'path' => $request->path(),
                    'method' => $request->method(),
                    'error' => $e->getMessage(),
                ]);

                return response()->json([
                    'message' => 'A server error occurred. Please try again later.',
                ], 500);
            }
        });

        $exceptions->render(function (\PDOException $e, $request) {
            if ($request->is('api/*') || $request->expectsJson()) {
                \Illuminate\Support\Facades\Log::error('PDO database error', [
                    'path' => $request->path(),
                    'method' => $request->method(),
                    'error' => $e->getMessage(),
                ]);

                return response()->json([
                    'message' => 'A server error occurred. Please try again later.',
                ], 500);
            }
        });

        $exceptions->render(function (\Throwable $e, $request) {
            if (
                ($request->is('api/*') || $request->expectsJson())
                && !($e instanceof \Illuminate\Validation\ValidationException)
                && !($e instanceof \Illuminate\Auth\AuthenticationException)
                && !($e instanceof \Illuminate\Auth\Access\AuthorizationException)
                && !($e instanceof \Illuminate\Database\Eloquent\ModelNotFoundException)
                && !($e instanceof \Symfony\Component\HttpKernel\Exception\HttpExceptionInterface)
            ) {
                \Illuminate\Support\Facades\Log::error('Unhandled API exception', [
                    'path' => $request->path(),
                    'method' => $request->method(),
                    'exception' => get_class($e),
                    'error' => $e->getMessage(),
                ]);

                return response()->json([
                    'message' => 'An unexpected server error occurred. Please try again later.',
                ], 500);
            }
        });
    })->create();
