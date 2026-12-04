<?php

namespace App\Http\Controllers\Clinic;

use App\Http\Controllers\Controller;
use App\Models\{Clinic, ClinicFaq, FbPageIntegration, Patient};
use App\Services\AuditLogger;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Str;

class SettingController extends Controller
{
    /**
     * Get clinic profile, branding and notification settings
     */
    public function getSettings(Request $request)
    {
        if (Gate::has('manage-clinic-settings') && !Gate::allows('manage-clinic-settings')) {
            return response()->json(['message' => 'Unauthorized: Only clinic owners and administrators can access clinic settings.'], 403);
        }

        $clinicId = $request->user()->clinic_id;

        $clinic = Clinic::with(['fbPageIntegration', 'tenant'])->findOrFail($clinicId);

        // Ensure every clinic has a unique inbound email webhook secret ready for auto-responder setup
        $settings = is_array($clinic->notification_settings) ? $clinic->notification_settings : [];
        if (empty($settings['email_webhook_secret'])) {
            $settings['email_webhook_secret'] = 'emsec_' . Str::random(32);
            if (!array_key_exists('email_auto_reply_enabled', $settings)) {
                $settings['email_auto_reply_enabled'] = true;
            }
            $clinic->update(['notification_settings' => $settings]);
        }

        return response()->json($clinic);
    }

    /**
     * Update clinic profile and notification settings
     */
    public function updateSettings(Request $request)
    {
        if (Gate::has('manage-clinic-settings') && !Gate::allows('manage-clinic-settings')) {
            return response()->json(['message' => 'Unauthorized: Only clinic owners and administrators can update clinic settings.'], 403);
        }

        $clinicId = $request->user()->clinic_id;

        $validated = $request->validate([
            'clinic_name' => 'required|string|max:255',
            'contact_number' => 'required|string|max:50',
            'address' => 'required|string|max:500',
            'email' => 'nullable|email|max:255',
            'logo_url' => [
                'nullable',
                'string',
                function ($attribute, $value, $fail) {
                    $val = trim((string) $value);
                    if ($val === '') {
                        return;
                    }
                    if (preg_match('/^data:image\/(png|jpe?g|webp|gif);base64,[A-Za-z0-9+\/=\r\n]+$/i', $val)) {
                        if (strlen($val) > 5 * 1024 * 1024) {
                            $fail('The logo image data is too large.');
                        }
                        return;
                    }
                    if (strlen($val) <= 2048 && filter_var($val, FILTER_VALIDATE_URL)) {
                        $scheme = strtolower((string) parse_url($val, PHP_URL_SCHEME));
                        if (in_array($scheme, ['http', 'https'], true)) {
                            return;
                        }
                    }
                    $fail('The logo URL must be a valid http(s) URL or a base64 raster image data URI (PNG, JPEG, WEBP, GIF).');
                },
            ],
            'branding_settings' => 'nullable|array',
            'branding_settings.primary_color' => 'nullable|string|max:32',
            'branding_settings.accent_color' => 'nullable|string|max:32',
            'branding_settings.website' => 'nullable|url:http,https|max:255',
            'branding_settings.city' => 'nullable|string|max:120',
            'operating_hours' => 'nullable|array',
            'operating_hours.*' => [
                function ($attribute, $value, $fail) {
                    if (is_string($value)) {
                        $trimmed = strtolower(trim($value));
                        if ($trimmed === '' || $trimmed === 'closed') {
                            return;
                        }
                        if (preg_match('/^\d{1,2}:\d{2}(\s*[ap]m)?\s*-\s*\d{1,2}:\d{2}(\s*[ap]m)?$/i', $trimmed)) {
                            return;
                        }
                        $fail("The {$attribute} must be 'closed' or a valid time range.");
                        return;
                    }
                    if (!is_array($value)) {
                        $fail("The {$attribute} must be an object or time range string.");
                        return;
                    }
                    foreach (['enabled', 'is_open', 'closed'] as $boolKey) {
                        if (array_key_exists($boolKey, $value) && !is_bool($value[$boolKey]) && !in_array($value[$boolKey], [0, 1, '0', '1'], true)) {
                            $fail("The {$attribute}.{$boolKey} must be a boolean.");
                        }
                    }
                    foreach (['open', 'close'] as $timeKey) {
                        if (array_key_exists($timeKey, $value) && $value[$timeKey] !== null && $value[$timeKey] !== '') {
                            if (!is_string($value[$timeKey]) || !preg_match('/^\d{1,2}:\d{2}(:\d{2})?(\s*[ap]m)?$/i', trim($value[$timeKey]))) {
                                $fail("The {$attribute}.{$timeKey} must be a valid time.");
                            }
                        }
                    }
                },
            ],
            'fb_page_id' => 'nullable|string|max:64',
            'page_access_token' => 'nullable|string|max:1024',
            'webhook_verify_token' => 'nullable|string|max:255',
            'notification_settings' => 'nullable|array',
            'notification_settings.allow_same_day_booking' => 'nullable|boolean',
            'notification_settings.advance_booking_limit' => 'nullable|string|max:64',
            'notification_settings.cancellation_lock_window_hours' => 'nullable|integer|min:0|max:168',
            'notification_settings.booking_policy_notice' => 'nullable|string|max:1000',
            'notification_settings.chatbot_welcome_template' => 'nullable|string|max:1000',
            'notification_settings.chatbot_location_address' => 'nullable|string|max:1000',
            'notification_settings.chatbot_payment_methods' => 'nullable|string|max:1000',
            'notification_settings.messenger_enabled' => 'nullable|boolean',
            'notification_settings.email_enabled' => 'nullable|boolean',
            'notification_settings.email_auto_reply_enabled' => 'nullable|boolean',
            'notification_settings.sms_enabled' => 'nullable|boolean',
            'notification_settings.smtp_enabled' => 'nullable|boolean',
            'notification_settings.smtp_host' => 'nullable|string|max:255',
            'notification_settings.smtp_port' => 'nullable|integer|between:1,65535',
            'notification_settings.smtp_username' => 'nullable|string|max:255',
            'notification_settings.smtp_password' => 'nullable|string|max:255',
            'notification_settings.smtp_encryption' => 'nullable|string|in:tls,ssl,none,',
            'notification_settings.smtp_from_address' => 'nullable|email|max:255',
            'notification_settings.smtp_from_name' => 'nullable|string|max:255',
            'notification_settings.email_from_name' => 'nullable|string|max:255',
            'notification_settings.email_reply_to' => 'nullable|email|max:255',
            'notification_settings.email_subject_approved' => 'nullable|string|max:255',
            'notification_settings.email_body_approved' => 'nullable|string|max:5000',
            'notification_settings.email_subject_cancelled' => 'nullable|string|max:255',
            'notification_settings.email_body_cancelled' => 'nullable|string|max:5000',
            'notification_settings.email_subject_reminder' => 'nullable|string|max:255',
            'notification_settings.email_body_reminder' => 'nullable|string|max:5000',
            'notification_settings.email_subject_completed' => 'nullable|string|max:255',
            'notification_settings.email_body_completed' => 'nullable|string|max:5000',
            'notification_settings.email_subject_booking' => 'nullable|string|max:255',
            'notification_settings.email_body_booking' => 'nullable|string|max:5000',
            'notification_settings.workflows' => 'nullable|array',
        ]);

        $clinic = Clinic::findOrFail($clinicId);

        $existingSettings = is_array($clinic->notification_settings) ? $clinic->notification_settings : [];
        $incomingSettings = $validated['notification_settings'] ?? [];
        $mergedSettings = array_merge($existingSettings, $incomingSettings);
        unset($mergedSettings['has_smtp_password']);

        if (array_key_exists('smtp_password', $incomingSettings) && trim((string) $incomingSettings['smtp_password']) !== '') {
            $mergedSettings['smtp_password'] = Crypt::encryptString((string) $incomingSettings['smtp_password']);
        } elseif (isset($existingSettings['smtp_password'])) {
            $mergedSettings['smtp_password'] = $existingSettings['smtp_password'];
        } else {
            unset($mergedSettings['smtp_password']);
        }

        $updateData = [
            'clinic_name' => $validated['clinic_name'],
            'contact_number' => $validated['contact_number'],
            'address' => $validated['address'],
            'notification_settings' => $mergedSettings,
        ];

        if ($request->has('email') && !empty($validated['email'])) {
            $updateData['email'] = $validated['email'];
        }
        if ($request->has('logo_url')) {
            $updateData['logo_url'] = $validated['logo_url'] ?? null;
        }
        if ($request->has('branding_settings')) {
            $updateData['branding_settings'] = $validated['branding_settings'] ?? null;
        }
        if ($request->has('operating_hours')) {
            $updateData['operating_hours'] = $validated['operating_hours'] ?? null;
        }

        $clinic->update($updateData);

        $notifSettings = $mergedSettings;

        // Upsert location FAQ if chatbot_location_address is provided
        if (isset($notifSettings['chatbot_location_address'])) {
            ClinicFaq::updateOrCreate(
                [
                    'clinic_id' => $clinic->id,
                    'category' => 'location',
                    'question' => 'Where is the clinic located?',
                ],
                [
                    'answer' => $notifSettings['chatbot_location_address'],
                    'keywords' => ['location', 'address', 'saan', 'parking', 'landmark', 'direksyon', 'map', 'near'],
                    'is_active' => true,
                ]
            );
        }

        // Upsert payment methods FAQ if chatbot_payment_methods is provided
        if (isset($notifSettings['chatbot_payment_methods'])) {
            ClinicFaq::updateOrCreate(
                [
                    'clinic_id' => $clinic->id,
                    'category' => 'pricing',
                    'question' => 'What payment methods do you accept?',
                ],
                [
                    'answer' => 'We accept the following payment methods: ' . $notifSettings['chatbot_payment_methods'],
                    'keywords' => ['payment', 'gcash', 'cash', 'credit card', 'maya', 'pay', 'bayad', 'methods'],
                    'is_active' => true,
                ]
            );
        }

        if ($request->has('fb_page_id')) {
            $existing = FbPageIntegration::where('clinic_id', $clinic->id)->first();
            $token = $request->page_access_token;
            if (empty($token) && $existing && $existing->fb_page_id === $request->fb_page_id) {
                $token = $existing->page_access_token;
            }

            FbPageIntegration::updateOrCreate(
                ['clinic_id' => $clinic->id],
                [
                    'fb_page_id' => $request->fb_page_id,
                    'fb_page_name' => $request->clinic_name,
                    'page_access_token' => $token,
                    'webhook_verify_token' => $request->webhook_verify_token ?: ($existing?->webhook_verify_token ?: 'dental_' . Str::random(32)),
                    'is_active' => !empty($request->fb_page_id) && !empty($token),
                ]
            );
        }

        AuditLogger::log(
            $clinic->id,
            'update_clinic_settings',
            'Clinic',
            $clinic->id,
            ['clinic_name' => $clinic->clinic_name],
            $request
        );

        return response()->json([
            'message' => 'Settings updated successfully.',
            'clinic' => $clinic->load('fbPageIntegration')
        ]);
    }

    /**
     * Trigger a test Email workflow dispatch directly from Clinic Settings
     */
    public function testEmailWorkflow(Request $request)
    {
        if (Gate::has('manage-clinic-settings') && !Gate::allows('manage-clinic-settings')) {
            return response()->json(['message' => 'Unauthorized: Only clinic owners and administrators can test email workflows.'], 403);
        }

        $clinicId = $request->user()->clinic_id;
        $clinic = Clinic::findOrFail($clinicId);

        $request->validate([
            'email' => 'required|email',
            'subject' => 'nullable|string',
            'body' => 'nullable|string',
        ]);

        $dummyPatient = new Patient([
            'full_name' => 'Sample Patient',
            'email' => $request->email,
        ]);

        $workflow = resolve(\App\Services\WorkflowAutomationService::class);
        $mailService = resolve(\App\Services\MailService::class);

        $subjTemplate = $request->subject ?? ($clinic->notification_settings['email_subject_approved'] ?? "Confirmed: Your Appointment at {$clinic->clinic_name}");
        $bodyTemplate = $request->body ?? ($clinic->notification_settings['email_body_approved'] ?? "<p>Dear <strong>{patient_name}</strong>,</p><p>Great news! Your dental appointment has been approved and confirmed by our team.</p>");

        $parsedSubj = $workflow->parseTemplate($subjTemplate, $clinic, $dummyPatient, null);
        $parsedBody = $workflow->parseTemplate($bodyTemplate, $clinic, $dummyPatient, null);
        $sampleDate = now()->addDay()->format('M d, Y');

        $success = $mailService->sendEmail($request->email, $parsedSubj, $parsedBody, $clinic->clinic_name, $clinic, [
            'badge_text' => 'APPOINTMENT CONFIRMATION',
            'headline' => 'Your visit is<br />confirmed.',
            'greeting' => 'Hello Sample Patient,',
            'intro' => 'This is a live preview of how automated patient notifications from <strong style="color: #0F3E38; font-weight: 600;">' . e($clinic->clinic_name) . '</strong> appear.',
            'card_title' => 'Appointment details',
            'meta_columns' => [
                ['label' => 'STATUS', 'value' => 'Confirmed', 'is_pill' => true],
                ['label' => 'DENTAL CLINIC', 'value' => $clinic->clinic_name],
                ['label' => 'SAMPLE SLOT', 'value' => "{$sampleDate} · 09:00 AM"],
            ],
            'footer_question' => 'Questions about this appointment?',
        ]);

        return response()->json([
            'success' => $success,
            'email' => $request->email,
            'subject' => $parsedSubj,
            'body' => $parsedBody,
            'detail' => $success ? 'Test Email workflow successfully dispatched via SMTP mailer.' : 'SMTP Mailer returned an error.'
        ]);
    }
}
