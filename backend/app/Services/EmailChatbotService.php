<?php

namespace App\Services;

use App\Models\{ChatSession, Clinic, ClinicFaq, DentalService, Notification, Patient};
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;

class EmailChatbotService
{
    public function __construct(
        protected MailService $mailService,
        protected WitAiService $witAi
    ) {}

    /**
     * Process an incoming patient email for a clinic and automatically reply with the
     * clinic's Public Booking Portal link (or services/hours/FAQ info + portal link).
     */
    public function handleIncomingEmail(Clinic $clinic, array $payload): array
    {
        $fromEmail = $this->extractEmailAddress((string) ($payload['from_email'] ?? ''));
        $fromName = trim((string) ($payload['from_name'] ?? ''));
        $subject = trim((string) ($payload['subject'] ?? ''));
        $body = trim((string) ($payload['body'] ?? ''));
        $messageId = trim((string) ($payload['message_id'] ?? ''));
        $isSimulation = (bool) ($payload['is_simulation'] ?? false);

        if ($fromEmail === '' || !filter_var($fromEmail, FILTER_VALIDATE_EMAIL)) {
            return ['handled' => false, 'reason' => 'invalid_sender_email'];
        }

        // 1. Block suspended, expired, or pending clinics
        $clinicStatus = strtolower((string) $clinic->status);
        if (in_array($clinicStatus, ['suspended', 'expired', 'pending', 'deleted', 'cancelled'], true)) {
            return ['handled' => false, 'reason' => 'clinic_inactive', 'clinic_status' => $clinicStatus];
        }

        $settings = is_array($clinic->notification_settings) ? $clinic->notification_settings : [];

        // 2. Respect clinic auto-responder toggle (unless explicitly running a settings test simulation)
        $emailEnabled = $settings['email_enabled'] ?? true;
        $autoReplyEnabled = $settings['email_auto_reply_enabled'] ?? true;
        if (!$isSimulation && (!$emailEnabled || !$autoReplyEnabled)) {
            return ['handled' => false, 'reason' => 'auto_reply_disabled'];
        }

        // 3. Anti-loop guard: never auto-reply to automated/system addresses or the clinic's own email
        if (!$isSimulation && $this->isAutomatedOrSelfSender($fromEmail, $clinic, $settings)) {
            Log::info('Email chatbot skipped automated/self sender', [
                'clinic_id' => $clinic->id,
                'from_email' => $fromEmail,
            ]);
            return ['handled' => false, 'reason' => 'ignored_automated_or_self_sender'];
        }

        // 4. Deduplication by message_id (24h window) to prevent duplicate replies on webhook retries
        if ($messageId !== '' && !$isSimulation) {
            $cacheKey = 'email_bot_msg_' . $clinic->id . '_' . sha1($messageId);
            if (!Cache::add($cacheKey, true, now()->addHours(24))) {
                return ['handled' => false, 'reason' => 'duplicate_message_id'];
            }
        }

        // 5. Combine subject + body and detect intent (Wit.ai + bilingual EN/TL keyword classifier)
        $combinedText = trim($subject . "\n" . $body);
        $intent = $this->detectIntent($combinedText);

        if ($fromName === '') {
            $localPart = explode('@', $fromEmail)[0] ?? 'Valued Patient';
            $fromName = Str::title(str_replace(['.', '_', '-'], ' ', $localPart));
        }

        // 6. Build the clinic-branded auto-reply payload (always includes the Public Booking Portal link)
        $reply = $this->buildReplyForIntent($clinic, $fromName, $subject, $combinedText, $intent);

        // 7. Dispatch the automated email reply via MailService
        $sent = $this->mailService->sendEmail(
            $fromEmail,
            $reply['subject'],
            $reply['body_html'],
            $clinic->clinic_name,
            $clinic,
            $reply['meta']
        );

        // 8. Persist the conversation into Patient + ChatSession so it appears in Dashboard Inbox → Email tab
        $patient = $this->upsertEmailPatient($clinic, $fromEmail, $fromName);
        $this->recordEmailConversation(
            $clinic,
            $patient,
            $fromEmail,
            $subject !== '' ? "[{$subject}] {$body}" : $body,
            $reply['inbox_summary'],
            $intent === 'general_inquiry'
        );

        // 9. Log notification history
        try {
            Notification::create([
                'clinic_id' => $clinic->id,
                'patient_id' => $patient->id,
                'appointment_id' => null,
                'notification_type' => 'booking_confirmation',
                'message' => "Auto-Reply ({$intent}) — Subject: {$reply['subject']}",
                'channel' => 'email',
                'status' => $sent ? 'sent' : 'failed',
                'sent_at' => $sent ? now() : null,
                'error_message' => $sent ? null : 'SMTP dispatch failed',
            ]);
        } catch (\Throwable $e) {
            Log::warning('Failed to log email chatbot notification record: ' . $e->getMessage());
        }

        return [
            'handled' => true,
            'sent' => $sent,
            'intent' => $intent,
            'to_email' => $fromEmail,
            'reply_subject' => $reply['subject'],
            'booking_url' => $clinic->getPublicBookingUrl(),
            'preview' => $reply['inbox_summary'],
        ];
    }

    /**
     * Detect intent using bilingual keyword matching first (fast & deterministic) with Wit.ai fallback.
     */
    public function detectIntent(string $text): string
    {
        $lower = strtolower($text);

        // 1. Booking / Appointment intent (English + Tagalog/Taglish)
        $bookingKeywords = [
            'book', 'booking', 'appointment', 'schedule', 'reschedule', 'reserve', 'slot',
            'pa-book', 'pabook', 'magpabook', 'magpa-book', 'magpa-schedule', 'paschedule',
            'pacheckup', 'pa-checkup', 'check up', 'check-up', 'checkup', 'set an appointment',
            'visit the clinic', 'dental visit', 'see a dentist', 'available date', 'available time',
        ];
        foreach ($bookingKeywords as $kw) {
            if (str_contains($lower, $kw)) {
                return 'book_appointment';
            }
        }

        // 2. Services & Pricing intent
        $serviceKeywords = [
            'price', 'pricing', 'rate', 'rates', 'cost', 'how much', 'magkano', 'presyo',
            'service', 'services', 'cleaning', 'prophylaxis', 'extraction', 'bunot',
            'pasta', 'filling', 'braces', 'whitening', 'root canal', 'denture', 'veneer',
        ];
        foreach ($serviceKeywords as $kw) {
            if (str_contains($lower, $kw)) {
                return 'view_services';
            }
        }

        // 3. Clinic Hours / Location / Payment / Contact intent
        $infoKeywords = [
            'hours', 'open', 'close', 'schedule of clinic', 'bukas', 'oras',
            'location', 'address', 'where', 'saan', 'landmark', 'parking', 'direction',
            'contact', 'phone', 'number', 'gcash', 'payment', 'maya', 'credit card', 'hmo',
        ];
        foreach ($infoKeywords as $kw) {
            if (str_contains($lower, $kw)) {
                return 'clinic_info';
            }
        }

        // 4. Wit.ai NLP fallback (if WIT_AI_SERVER_TOKEN is configured and not in testing)
        if (!app()->environment('testing')) {
            try {
                $witResponse = $this->witAi->analyze(Str::limit($text, 250, ''));
                $topIntent = $this->witAi->getTopIntent($witResponse);
                if (in_array($topIntent, ['book_appointment', 'schedule_appointment', 'booking'], true)) {
                    return 'book_appointment';
                }
                if (in_array($topIntent, ['view_services', 'pricing', 'service_inquiry'], true)) {
                    return 'view_services';
                }
                if (in_array($topIntent, ['clinic_hours', 'clinic_location', 'faq'], true)) {
                    return 'clinic_info';
                }
            } catch (\Throwable $e) {
                Log::debug('EmailChatbot Wit.ai fallback skipped: ' . $e->getMessage());
            }
        }

        return 'general_inquiry';
    }

    /**
     * Build the branded email content & CTA button metadata based on detected intent.
     */
    protected function buildReplyForIntent(Clinic $clinic, string $patientName, string $incomingSubject, string $combinedText, string $intent): array
    {
        $bookingUrl = $clinic->getPublicBookingUrl();
        $escapedName = e($patientName);
        $escapedClinic = e($clinic->clinic_name);
        $hoursSummary = $this->formatOperatingHoursSummary($clinic);

        $reSubjectPrefix = $incomingSubject !== ''
            ? (str_starts_with(strtolower($incomingSubject), 're:') ? $incomingSubject : "Re: {$incomingSubject}")
            : "Online Booking Portal — {$clinic->clinic_name}";

        if ($intent === 'view_services') {
            $services = DentalService::where('clinic_id', $clinic->id)
                ->where('is_active', true)
                ->orderBy('sort_order')
                ->take(8)
                ->get();

            $serviceChecklist = $services->map(function ($svc) {
                $price = '₱' . number_format((float) $svc->price, 0);
                return "{$svc->service_name} — {$price} ({$svc->duration_minutes} mins)";
            })->values()->all();

            if (empty($serviceChecklist)) {
                $serviceChecklist = ['View our full list of dental treatments and live pricing inside the booking portal.'];
            }

            return [
                'subject' => $reSubjectPrefix,
                'body_html' => '<p>Here are our available dental services at <strong>' . $escapedClinic . '</strong>. Click the button below to view real-time available slots and book your visit online.</p>',
                'meta' => [
                    'badge_text' => 'SERVICES & ONLINE BOOKING',
                    'headline' => 'Our dental services<br />&amp; instant booking.',
                    'greeting' => "Hello {$escapedName},",
                    'intro' => "Thank you for reaching out to <strong style=\"color: #0F3E38; font-weight: 600;\">{$escapedClinic}</strong>! Here is a quick look at our services, along with a direct link to book your appointment online.",
                    'card_title' => 'Clinic overview',
                    'meta_columns' => [
                        ['label' => 'DENTAL CLINIC', 'value' => $clinic->clinic_name],
                        ['label' => 'CONTACT', 'value' => $clinic->contact_number ?: 'Available in portal'],
                        ['label' => 'HOURS', 'value' => $hoursSummary],
                    ],
                    'checklist_label' => 'AVAILABLE SERVICES & RATES',
                    'checklist' => $serviceChecklist,
                    'cta_url' => $bookingUrl,
                    'cta_label' => 'Book a Service Online →',
                    'fallback_label' => 'open the online booking portal.',
                    'footer_question' => 'Need help choosing a treatment?',
                ],
                'inbox_summary' => "Auto-replied with clinic services & prices plus online booking portal link: {$bookingUrl}",
            ];
        }

        if ($intent === 'clinic_info') {
            $faqChecklist = $this->findMatchingFaqBullets($clinic, $combinedText);
            if (empty($faqChecklist)) {
                $faqChecklist = array_values(array_filter([
                    $clinic->address ? "Location: {$clinic->address}" : null,
                    $clinic->contact_number ? "Phone: {$clinic->contact_number}" : null,
                    "Operating Hours: {$hoursSummary}",
                ]));
            }

            return [
                'subject' => $reSubjectPrefix,
                'body_html' => '<p>Here are our clinic details at <strong>' . $escapedClinic . '</strong>. If you would like to reserve a slot, you can book directly online anytime using the button below.</p>',
                'meta' => [
                    'badge_text' => 'CLINIC INFORMATION',
                    'headline' => 'Here’s everything you<br />need for your visit.',
                    'greeting' => "Hello {$escapedName},",
                    'intro' => "Thanks for messaging <strong style=\"color: #0F3E38; font-weight: 600;\">{$escapedClinic}</strong>! Below are our clinic details and a quick link to our online booking portal.",
                    'card_title' => 'Clinic details',
                    'meta_columns' => [
                        ['label' => 'DENTAL CLINIC', 'value' => $clinic->clinic_name],
                        ['label' => 'HOURS', 'value' => $hoursSummary],
                        ['label' => 'CONTACT', 'value' => $clinic->contact_number ?: 'See below'],
                    ],
                    'checklist_label' => 'HELPFUL INFO',
                    'checklist' => $faqChecklist,
                    'cta_url' => $bookingUrl,
                    'cta_label' => 'Book Appointment Online →',
                    'fallback_label' => 'open the online booking portal.',
                    'footer_question' => 'Have another question for our clinic?',
                ],
                'inbox_summary' => "Auto-replied with clinic hours/location info and booking portal link: {$bookingUrl}",
            ];
        }

        if ($intent === 'book_appointment') {
            return [
                'subject' => $reSubjectPrefix,
                'body_html' => '<p>You can pick your preferred dental service, date, and time slot right away through our secure <strong>' . $escapedClinic . '</strong> Patient Booking Portal.</p>',
                'meta' => [
                    'badge_text' => 'ONLINE BOOKING PORTAL',
                    'headline' => 'Book your dental<br />appointment online.',
                    'greeting' => "Hello {$escapedName},",
                    'intro' => "We’d love to see you at <strong style=\"color: #0F3E38; font-weight: 600;\">{$escapedClinic}</strong>! Use our online booking portal below to choose your preferred service and available time slot in seconds.",
                    'card_title' => 'Quick clinic details',
                    'meta_columns' => [
                        ['label' => 'DENTAL CLINIC', 'value' => $clinic->clinic_name],
                        ['label' => 'HOURS', 'value' => $hoursSummary],
                        ['label' => 'LOCATION', 'value' => $clinic->address ?: 'Clinic Directory'],
                    ],
                    'checklist_label' => 'HOW TO BOOK IN 3 EASY STEPS',
                    'checklist' => [
                        'Select your preferred dental service and view real-time open slots.',
                        'Pick a date and time that works best for you.',
                        'Enter your patient details and receive instant email confirmation & reminders.',
                    ],
                    'cta_url' => $bookingUrl,
                    'cta_label' => 'Book Appointment Now →',
                    'fallback_label' => 'open the online booking portal.',
                    'footer_question' => 'Need assistance with your schedule?',
                ],
                'inbox_summary' => "Auto-replied with Patient Booking Portal link: {$bookingUrl}",
            ];
        }

        // General inquiry: acknowledge receipt, flag for staff follow-up, and still share the portal link
        return [
            'subject' => $reSubjectPrefix,
            'body_html' => '<p>We’ve received your email and forwarded it to our clinic team at <strong>' . $escapedClinic . '</strong>. A staff member will reply to you shortly. If you’d like to book an appointment right away, you can use our online portal below.</p>',
            'meta' => [
                'badge_text' => 'MESSAGE RECEIVED',
                'headline' => 'We received your<br />message.',
                'greeting' => "Hello {$escapedName},",
                'intro' => "Thank you for contacting <strong style=\"color: #0F3E38; font-weight: 600;\">{$escapedClinic}</strong>. Our front-desk team has been notified and will get back to you shortly.",
                'card_title' => 'While you wait',
                'meta_columns' => [
                    ['label' => 'STATUS', 'value' => 'Received', 'is_pill' => true],
                    ['label' => 'DENTAL CLINIC', 'value' => $clinic->clinic_name],
                    ['label' => 'CONTACT', 'value' => $clinic->contact_number ?: $hoursSummary],
                ],
                'cta_url' => $bookingUrl,
                'cta_label' => 'Book Appointment Online →',
                'fallback_label' => 'open our online booking portal.',
                'footer_question' => 'Need urgent dental assistance?',
            ],
            'inbox_summary' => "Auto-acknowledged patient inquiry (flagged for staff follow-up) and shared booking portal link: {$bookingUrl}",
        ];
    }

    /**
     * Find or create the patient record tied to this email address within the clinic.
     */
    protected function upsertEmailPatient(Clinic $clinic, string $email, string $name): Patient
    {
        $patient = Patient::withoutGlobalScopes()
            ->where('clinic_id', $clinic->id)
            ->whereRaw('LOWER(email) = ?', [strtolower($email)])
            ->first();

        if ($patient) {
            return $patient;
        }

        return Patient::create([
            'clinic_id' => $clinic->id,
            'full_name' => $name,
            'email' => strtolower($email),
            'contact_number' => 'Email Inquiry',
            'fb_messenger_id' => 'email_' . substr(sha1(strtolower($email)), 0, 16),
        ]);
    }

    /**
     * Persist incoming patient email and automated bot reply to ChatSession so staff can view/reply in Dashboard Inbox.
     */
    protected function recordEmailConversation(
        Clinic $clinic,
        Patient $patient,
        string $email,
        string $incomingText,
        string $botReplyText,
        bool $needsStaff
    ): void {
        $emailKey = 'email_' . substr(sha1(strtolower($email)), 0, 16);

        $session = ChatSession::withoutGlobalScopes()
            ->where('clinic_id', $clinic->id)
            ->where(function ($q) use ($patient, $emailKey) {
                $q->where('patient_id', $patient->id)
                  ->orWhere('fb_messenger_id', $emailKey);
            })
            ->latest('last_interaction_at')
            ->first();

        if (!$session) {
            $session = ChatSession::create([
                'clinic_id' => $clinic->id,
                'patient_id' => $patient->id,
                'fb_messenger_id' => $patient->fb_messenger_id ?: $emailKey,
                'session_id' => (string) Str::uuid(),
                'current_step' => 'email_auto_reply',
                'context_data' => ['channel' => 'email'],
                'last_interaction_at' => now(),
            ]);
        }

        $context = is_array($session->context_data) ? $session->context_data : [];
        $history = is_array($context['chat_history'] ?? null) ? $context['chat_history'] : [];
        $nowTime = now()->format('g:i A');

        $history[] = [
            'id' => 'email_in_' . time() . '_' . rand(100, 999),
            'sender' => 'patient',
            'text' => Str::limit(trim($incomingText), 1000),
            'time' => $nowTime,
            'channel' => 'Email',
        ];
        $history[] = [
            'id' => 'email_bot_' . time() . '_' . rand(100, 999),
            'sender' => 'bot',
            'text' => $botReplyText,
            'time' => $nowTime,
            'channel' => 'Email',
        ];

        $context['chat_history'] = array_slice($history, -50);
        $context['channel'] = 'email';
        $context['last_message'] = Str::limit(trim($incomingText), 200);
        $context['unread'] = $needsStaff;
        $context['needs_staff'] = $needsStaff;
        $context['resolved'] = !$needsStaff;

        $session->update([
            'patient_id' => $patient->id,
            'context_data' => $context,
            'last_interaction_at' => now(),
        ]);
    }

    /**
     * Extract bare email address from formats like `"Juan Dela Cruz <juan@gmail.com>"` or `"juan@gmail.com"`.
     */
    public function extractEmailAddress(string $raw): string
    {
        $trimmed = trim($raw);
        if (preg_match('/<([^>]+)>/', $trimmed, $m)) {
            return strtolower(trim($m[1]));
        }
        return strtolower($trimmed);
    }

    /**
     * Guard against auto-reply loops by ignoring noreply, daemon, or clinic's own email addresses.
     */
    protected function isAutomatedOrSelfSender(string $fromEmail, Clinic $clinic, array $settings): bool
    {
        $lower = strtolower($fromEmail);
        $blockedPrefixes = ['noreply@', 'no-reply@', 'donotreply@', 'do-not-reply@', 'mailer-daemon@', 'postmaster@', 'bounce@', 'notifications@'];
        foreach ($blockedPrefixes as $prefix) {
            if (str_starts_with($lower, $prefix)) {
                return true;
            }
        }

        $selfEmails = array_filter(array_map(
            fn ($e) => strtolower(trim((string) $e)),
            [
                $clinic->email ?? '',
                $settings['email_reply_to'] ?? '',
                $settings['smtp_from_address'] ?? '',
                config('mail.from.address', ''),
            ]
        ));

        return in_array($lower, $selfEmails, true);
    }

    protected function formatOperatingHoursSummary(Clinic $clinic): string
    {
        $raw = $clinic->operating_hours;
        if (is_string($raw)) {
            $raw = json_decode($raw, true);
        }
        if (!is_array($raw) || empty($raw)) {
            return 'Mon–Sat · 9:00 AM – 6:00 PM';
        }
        foreach ($raw as $day => $val) {
            if (is_string($val) && strtolower(trim($val)) !== 'closed' && trim($val) !== '') {
                return "{$day}: {$val}";
            }
            if (is_array($val) && ($val['enabled'] ?? $val['is_open'] ?? false) && !empty($val['open']) && !empty($val['close'])) {
                return "{$day}: {$val['open']} – {$val['close']}";
            }
        }
        return 'Check booking portal for open hours';
    }

    protected function findMatchingFaqBullets(Clinic $clinic, string $combinedText): array
    {
        $lower = strtolower($combinedText);
        $faqs = ClinicFaq::where('clinic_id', $clinic->id)
            ->where('is_active', true)
            ->get();

        $matched = [];
        foreach ($faqs as $faq) {
            $keywords = is_array($faq->keywords) ? $faq->keywords : [];
            foreach ($keywords as $kw) {
                if (is_string($kw) && $kw !== '' && str_contains($lower, strtolower($kw))) {
                    $matched[] = "{$faq->question} — {$faq->answer}";
                    break;
                }
            }
        }

        return array_slice($matched, 0, 4);
    }
}
