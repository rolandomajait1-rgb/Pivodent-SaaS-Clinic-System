<?php

namespace App\Http\Controllers;

use App\Models\{Clinic, FbPageIntegration};
use App\Services\ChatbotService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Log;

class DentalWebhookController extends Controller
{
    public function __construct(
        protected ChatbotService $chatbot
    ) {}

    /**
     * Verify webhook (GET request from Facebook)
     */
    public function verify(Request $request)
    {
        $mode = $request->query('hub_mode');
        $token = $request->query('hub_verify_token');
        $challenge = $request->query('hub_challenge');

        if (
            !is_string($mode) || $mode !== 'subscribe' ||
            !is_string($token) || trim($token) === '' ||
            !is_string($challenge) || trim($challenge) === ''
        ) {
            Log::warning('Webhook verification failed: missing or invalid parameters', [
                'mode' => is_string($mode) ? $mode : null,
            ]);

            return response('Forbidden', 403, ['Content-Type' => 'text/plain']);
        }

        $verifyToken = config('services.facebook.webhook_verify_token');
        $isTokenValid = is_string($verifyToken) && $verifyToken !== '' && hash_equals($verifyToken, $token);

        if (!$isTokenValid) {
            $dbToken = FbPageIntegration::whereNotNull('webhook_verify_token')
                ->where('webhook_verify_token', '!=', '')
                ->where('webhook_verify_token', $token)
                ->value('webhook_verify_token');

            if (is_string($dbToken) && $dbToken !== '' && hash_equals($dbToken, $token)) {
                $isTokenValid = true;
            }
        }

        if ($isTokenValid) {
            Log::info('Webhook verified successfully');
            return response($challenge, 200, ['Content-Type' => 'text/plain']);
        }

        Log::warning('Webhook verification failed', [
            'mode' => $mode,
        ]);

        return response('Forbidden', 403, ['Content-Type' => 'text/plain']);
    }

    /**
     * Handle incoming webhook events (POST request from Facebook)
     */
    public function handle(Request $request)
    {
        $data = $request->all();

        Log::info('Webhook received, validating payload');

        // Verify this is a page subscription
        if (!is_string($data['object'] ?? null) || $data['object'] !== 'page') {
            return response('Not a page subscription', 404);
        }

        $request->validate([
            'object' => 'required|string|in:page',
            'entry' => 'present|array',
            'entry.*.id' => 'required|string',
            'entry.*.messaging' => 'nullable|array',
        ]);

        // In automated tests, run synchronously so test assertions evaluate immediately.
        // In production/web requests, dispatch after sending the 200 OK response to Facebook.
        // This ensures Facebook gets 200 OK immediately and prevents timeout-based retry loops.
        if (app()->environment('testing')) {
            \App\Jobs\ProcessMessengerWebhook::dispatchSync($data);
        } else {
            \App\Jobs\ProcessMessengerWebhook::dispatchAfterResponse($data);
        }

        // Always return 200 OK immediately so Facebook knows we received it
        return response('EVENT_RECEIVED', 200, ['Content-Type' => 'text/plain']);
    }
}
