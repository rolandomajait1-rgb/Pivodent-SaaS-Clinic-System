<?php

namespace App\Http\Controllers;

use App\Models\Clinic;
use App\Services\EmailChatbotService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;

class EmailWebhookController extends Controller
{
    public function __construct(
        protected EmailChatbotService $emailChatbot
    ) {}

    /**
     * Public Inbound Email Webhook endpoint.
     * Supports Google Apps Script Gmail Bridge, Cloudflare Email Workers, Mailgun, SendGrid, and Postmark payloads.
     */
    public function handle(Request $request, ?string $clinicSlug = null)
    {
        $rawFrom = (string) ($request->input('from_email')
            ?? $request->input('from')
            ?? $request->input('sender')
            ?? '');

        $rawTo = (string) ($request->input('to_email')
            ?? $request->input('to')
            ?? $request->input('recipient')
            ?? '');

        $fromEmail = $this->emailChatbot->extractEmailAddress($rawFrom);
        $fromName = trim((string) ($request->input('from_name') ?? $this->extractDisplayName($rawFrom)));
        $subject = trim((string) ($request->input('subject') ?? ''));
        $body = trim((string) ($request->input('body')
            ?? $request->input('stripped-text')
            ?? $request->input('body-plain')
            ?? $request->input('text')
            ?? ''));
        $messageId = trim((string) ($request->input('message_id')
            ?? $request->input('Message-Id')
            ?? $request->input('message-id')
            ?? ''));

        if ($fromEmail === '' || !filter_var($fromEmail, FILTER_VALIDATE_EMAIL)) {
            return response()->json([
                'success' => false,
                'message' => 'A valid sender email (from_email / from) is required.',
            ], 422);
        }

        // Resolve target clinic by slug parameter or recipient email
        $clinic = $this->resolveClinic($clinicSlug, $rawTo);
        if (!$clinic) {
            return response()->json([
                'success' => false,
                'message' => 'Target clinic not found.',
            ], 404);
        }

        // Verify per-clinic webhook secret (prevents unauthorized spam/spoofing)
        $settings = is_array($clinic->notification_settings) ? $clinic->notification_settings : [];
        $expectedSecret = trim((string) ($settings['email_webhook_secret'] ?? ''));
        $providedSecret = trim((string) ($request->header('X-Email-Webhook-Secret')
            ?? $request->input('webhook_secret')
            ?? ''));

        if ($expectedSecret === '' || $providedSecret === '' || !hash_equals($expectedSecret, $providedSecret)) {
            Log::warning('Unauthorized inbound email webhook attempt', [
                'clinic_id' => $clinic->id,
                'ip' => $request->ip(),
            ]);
            return response()->json([
                'success' => false,
                'message' => 'Invalid or missing email webhook secret.',
            ], 403);
        }

        $result = $this->emailChatbot->handleIncomingEmail($clinic, [
            'from_email' => $fromEmail,
            'from_name' => $fromName,
            'subject' => $subject,
            'body' => $body,
            'message_id' => $messageId,
            'is_simulation' => false,
        ]);

        return response()->json([
            'success' => true,
            'clinic_id' => $clinic->id,
            'result' => $result,
        ]);
    }

    /**
     * Authenticated simulator endpoint for Clinic Settings → Communication Channels
     * so clinic owners/admins can test the Email Auto-Responder live.
     */
    public function simulate(Request $request)
    {
        if (Gate::has('manage-clinic-settings') && !Gate::allows('manage-clinic-settings')) {
            return response()->json([
                'message' => 'Unauthorized: Only clinic owners and administrators can test the email auto-responder.'
            ], 403);
        }

        $validated = $request->validate([
            'email' => 'required|email|max:255',
            'name' => 'nullable|string|max:120',
            'subject' => 'nullable|string|max:255',
            'message' => 'required|string|max:2000',
        ]);

        $clinic = Clinic::with('tenant')->findOrFail($request->user()->clinic_id);

        $result = $this->emailChatbot->handleIncomingEmail($clinic, [
            'from_email' => $validated['email'],
            'from_name' => trim((string) ($validated['name'] ?? 'Sample Patient')) ?: 'Sample Patient',
            'subject' => trim((string) ($validated['subject'] ?? 'Appointment Inquiry')) ?: 'Appointment Inquiry',
            'body' => $validated['message'],
            'message_id' => 'sim_' . Str::uuid(),
            'is_simulation' => true,
        ]);

        return response()->json([
            'success' => (bool) ($result['sent'] ?? false),
            'intent' => $result['intent'] ?? 'general_inquiry',
            'booking_url' => $result['booking_url'] ?? $clinic->getPublicBookingUrl(),
            'reply_subject' => $result['reply_subject'] ?? '',
            'preview' => $result['preview'] ?? '',
            'message' => ($result['sent'] ?? false)
                ? "Auto-reply ({$result['intent']}) sent to {$validated['email']} with your Booking Portal link!"
                : 'Auto-reply was generated and logged to Inbox, but SMTP dispatch failed. Please check mail settings.',
        ]);
    }

    protected function resolveClinic(?string $clinicSlug, string $rawTo): ?Clinic
    {
        if ($clinicSlug !== null && trim($clinicSlug) !== '') {
            $slugStr = trim($clinicSlug);
            if (ctype_digit($slugStr)) {
                return Clinic::with('tenant')->find((int) $slugStr);
            }

            $bySubdomain = Clinic::with('tenant')
                ->whereHas('tenant', fn ($q) => $q->where('subdomain', $slugStr))
                ->first();
            if ($bySubdomain) {
                return $bySubdomain;
            }

            $match = Clinic::select(['id', 'clinic_name'])
                ->cursor()
                ->first(fn ($c) => Str::slug($c->clinic_name) === $slugStr);
            if ($match) {
                return Clinic::with('tenant')->find($match->id);
            }
        }

        $toEmail = $this->emailChatbot->extractEmailAddress($rawTo);
        if ($toEmail !== '' && filter_var($toEmail, FILTER_VALIDATE_EMAIL)) {
            $byEmail = Clinic::with('tenant')
                ->whereRaw('LOWER(email) = ?', [$toEmail])
                ->first();
            if ($byEmail) {
                return $byEmail;
            }

            // Fallback: match notification_settings.email_reply_to
            foreach (Clinic::with('tenant')->cursor() as $candidate) {
                $replyTo = strtolower(trim((string) ($candidate->notification_settings['email_reply_to'] ?? '')));
                if ($replyTo !== '' && $replyTo === $toEmail) {
                    return $candidate;
                }
            }
        }

        return null;
    }

    protected function extractDisplayName(string $rawFrom): string
    {
        if (preg_match('/^\s*"?([^"<]+?)"?\s*<[^>]+>/', $rawFrom, $m)) {
            return trim($m[1]);
        }
        return '';
    }
}
