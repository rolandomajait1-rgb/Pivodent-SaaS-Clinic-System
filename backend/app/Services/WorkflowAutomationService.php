<?php

namespace App\Services;

use App\Models\{Clinic, Patient, Appointment, Notification};
use Carbon\Carbon;
use Illuminate\Support\Facades\Log;

class WorkflowAutomationService
{
    public function __construct(
        protected MailService $mailService,
        protected MessengerService $messengerService
    ) {}

    /**
     * Trigger dynamic workflow for a given event type across active channels (Email & Messenger)
     */
    public function triggerWorkflow(
        Clinic $clinic,
        Patient $patient,
        ?Appointment $appointment,
        string $eventType,
        array $extraData = []
    ): array {
        $results = [
            'email' => ['sent' => false, 'message' => null],
            'messenger' => ['sent' => false, 'message' => null],
        ];

        $notifSettings = $clinic->notification_settings ?? [];

        // 1. Process Email Workflow
        $emailEnabled = $notifSettings['email_enabled'] ?? true;
        if ($emailEnabled && !empty($patient->email) && $this->isEmailEventAllowed($eventType, $notifSettings)) {
            $emailDetails = $this->getEmailDetails($eventType, $clinic, $patient, $appointment, $notifSettings, $extraData);
            if ($emailDetails) {
                $emailSuccess = $this->mailService->sendEmail(
                    $patient->email,
                    $emailDetails['subject'],
                    $emailDetails['body'],
                    $clinic->clinic_name,
                    $clinic,
                    $emailDetails['meta'] ?? []
                );

                $notifTypeEnum = $this->mapEventTypeToNotificationEnum($eventType);
                Notification::create([
                    'clinic_id' => $clinic->id,
                    'patient_id' => $patient->id,
                    'appointment_id' => $appointment?->id,
                    'notification_type' => $notifTypeEnum,
                    'message' => "Subject: {$emailDetails['subject']}\n\n{$emailDetails['body']}",
                    'channel' => 'email',
                    'status' => $emailSuccess ? 'sent' : 'failed',
                    'sent_at' => $emailSuccess ? now() : null,
                    'error_message' => $emailSuccess ? null : 'SMTP dispatch failed',
                ]);

                $results['email'] = [
                    'sent' => $emailSuccess,
                    'message' => $emailDetails['body']
                ];
            }
        }

        // 2. Process Messenger Workflow
        $integration = $clinic->fbPageIntegration()->where('is_active', true)->latest()->first() ?? $clinic->fbPageIntegration;
        $messengerEnabled = $notifSettings['messenger_enabled'] ?? true;
        if ($messengerEnabled && $integration && $integration->is_active && !empty($patient->fb_messenger_id) && !str_starts_with($patient->fb_messenger_id, 'walkin_') && !str_starts_with($patient->fb_messenger_id, 'web_') && !str_starts_with($patient->fb_messenger_id, 'email_')) {
            $messengerText = $this->getMessengerMessage($eventType, $clinic, $patient, $appointment, $notifSettings, $extraData);
            if (!empty($messengerText)) {
                try {
                    $tag = match ($eventType) {
                        'appointment_approved', 'appointment_rescheduled', 'appointment_reminder', 'appointment_reminder_today', 'appointment_cancelled' => 'CONFIRMED_VISIT_UPDATE',
                        default => null,
                    };

                    $quickReplies = match ($eventType) {
                        'booking_created', 'appointment_approved', 'appointment_reminder', 'appointment_reminder_today' => [
                            ['title' => '📋 My Appointments', 'payload' => 'VIEW_APPOINTMENTS'],
                            ['title' => '📞 Contact Us', 'payload' => 'CONTACT_US'],
                            ['title' => '👋 End Chat', 'payload' => 'END_CONVERSATION'],
                            ['title' => '🏠 Main Menu', 'payload' => 'MAIN_MENU'],
                        ],
                        'appointment_cancelled' => [
                            ['title' => '📅 Book Appointment', 'payload' => 'BOOK_APPOINTMENT'],
                            ['title' => '📞 Contact Us', 'payload' => 'CONTACT_US'],
                            ['title' => '👋 End Chat', 'payload' => 'END_CONVERSATION'],
                            ['title' => '🏠 Main Menu', 'payload' => 'MAIN_MENU'],
                        ],
                        default => [
                            ['title' => '📋 My Appointments', 'payload' => 'VIEW_APPOINTMENTS'],
                            ['title' => '👋 End Chat', 'payload' => 'END_CONVERSATION'],
                            ['title' => '🏠 Main Menu', 'payload' => 'MAIN_MENU'],
                        ],
                    };

                    $msgrSuccess = $this->messengerService->sendQuickReplies(
                        $patient->fb_messenger_id,
                        $messengerText,
                        $quickReplies,
                        $integration,
                        $tag
                    );

                    // Fallback to standard text message if quick replies format failed
                    if (!$msgrSuccess) {
                        $msgrSuccess = $this->messengerService->sendTextMessage(
                            $patient->fb_messenger_id,
                            $messengerText,
                            $integration,
                            null
                        );
                    }
                    
                    $notifTypeEnum = $this->mapEventTypeToNotificationEnum($eventType);
                    Notification::create([
                        'clinic_id' => $clinic->id,
                        'patient_id' => $patient->id,
                        'appointment_id' => $appointment?->id,
                        'notification_type' => $notifTypeEnum,
                        'message' => $messengerText,
                        'channel' => 'messenger',
                        'status' => $msgrSuccess ? 'sent' : 'failed',
                        'sent_at' => $msgrSuccess ? now() : null,
                    ]);

                    $results['messenger'] = [
                        'sent' => $msgrSuccess,
                        'message' => $messengerText
                    ];
                } catch (\Exception $e) {
                    Log::error('Workflow Messenger error: ' . $e->getMessage());
                }
            }
        }

        return $results;
    }

    /**
     * Map internal event types to database Notification Enum types
     */
    protected function mapEventTypeToNotificationEnum(string $eventType): string
    {
        return match ($eventType) {
            'booking_created' => 'booking_confirmation',
            'appointment_approved' => 'approval',
            'appointment_cancelled' => 'cancellation',
            'appointment_rescheduled' => 'reschedule',
            'appointment_completed' => 'follow_up',
            'appointment_reminder' => 'reminder_24h',
            'appointment_reminder_today' => 'reminder_3h',
            'appointment_serving' => 'queue_update',
            default => 'booking_confirmation',
        };
    }

    protected function isEmailEventAllowed(string $eventType, array $settings): bool
    {
        return match ($eventType) {
            'booking_created', 'appointment_approved' => $settings['email_confirmation_enabled'] ?? true,
            'appointment_reminder' => $settings['email_reminder_enabled'] ?? true,
            'appointment_completed' => $settings['email_post_visit_enabled'] ?? true,
            default => true,
        };
    }

    /**
     * Render Email Subject and HTML body details
     */
    public function getEmailDetails(
        string $eventType,
        Clinic $clinic,
        Patient $patient,
        ?Appointment $appointment,
        array $settings,
        array $extraData = []
    ): array {
        switch ($eventType) {
            case 'booking_created':
                $subject = "Booking Request Received - {$clinic->clinic_name}";
                $bodyTemplate = "
                    <p>Dear <strong>{patient_name}</strong>,</p>
                    <p>Thank you for submitting your booking request with <strong>{clinic_name}</strong>.</p>
                    <ul>
                        <li><strong>Reference:</strong> {reference}</li>
                        <li><strong>Service:</strong> {service_name}</li>
                        <li><strong>Requested Date:</strong> {date}</li>
                        <li><strong>Requested Time:</strong> {time}</li>
                    </ul>
                    <p>Our clinical team is reviewing your schedule request and will send an official confirmation shortly.</p>
                    <p>Best regards,<br>The {clinic_name} Team</p>
                ";
                break;

            case 'appointment_approved':
                $subject = $settings['email_subject_approved'] ?? "Confirmed: Your Appointment at {$clinic->clinic_name}";
                $defaultBody = "
                    <p>Dear <strong>{patient_name}</strong>,</p>
                    <p>Great news! Your dental appointment has been approved and confirmed by our team.</p>
                    <ul>
                        <li><strong>Reference:</strong> {reference}</li>
                        <li><strong>Service:</strong> {service_name}</li>
                        <li><strong>Date:</strong> {date}</li>
                        <li><strong>Time:</strong> {time}</li>
                    </ul>
                    <p><strong>Location:</strong> {clinic_address}</p>
                    <p>Please arrive at least 10 minutes before your scheduled time. If you need to cancel or reschedule, please reach out to us at {clinic_phone}.</p>
                    <p>See you soon!</p>
                ";
                $bodyTemplate = $settings['email_body_approved'] ?? $defaultBody;
                break;

            case 'appointment_cancelled':
                $subject = $settings['email_subject_cancelled'] ?? "Cancelled: Your Appointment at {$clinic->clinic_name}";
                $defaultBody = "
                    <p>Dear <strong>{patient_name}</strong>,</p>
                    <p>Please be advised that your dental appointment (Reference: <strong>{reference}</strong>) has been cancelled by our staff.</p>
                    <p><strong>{reason}</strong></p>
                    <p>If you wish to schedule another visit or discuss this cancellation, feel free to call us at {clinic_phone}.</p>
                    <p>Best regards,<br>The {clinic_name} Team</p>
                ";
                $bodyTemplate = $settings['email_body_cancelled'] ?? $defaultBody;
                break;

            case 'appointment_rescheduled':
                $subject = "Rescheduled: Your Appointment at {$clinic->clinic_name}";
                $bodyTemplate = "
                    <p>Dear <strong>{patient_name}</strong>,</p>
                    <p>Your appointment at <strong>{clinic_name}</strong> has been updated to a new schedule:</p>
                    <ul>
                        <li><strong>Reference:</strong> {reference}</li>
                        <li><strong>New Date:</strong> {date}</li>
                        <li><strong>New Time:</strong> {time}</li>
                        <li><strong>Service:</strong> {service_name}</li>
                    </ul>
                    <p>If this new slot does not work for you, please contact us at {clinic_phone}.</p>
                    <p>Best regards,<br>The {clinic_name} Team</p>
                ";
                break;

            case 'appointment_completed':
                $subject = "Thank you for visiting {$clinic->clinic_name}!";
                $bodyTemplate = "
                    <p>Dear <strong>{patient_name}</strong>,</p>
                    <p>Thank you for choosing <strong>{clinic_name}</strong> for your <strong>{service_name}</strong> treatment today!</p>
                    <p>Please follow any prescribed post-treatment care instructions. If you experience any discomfort or have questions, don't hesitate to reach out to us at {clinic_phone}.</p>
                    <p>Wishing you a healthy smile,<br>The {clinic_name} Team</p>
                ";
                break;

            case 'appointment_reminder':
                $subject = "Reminder: Your Dental Appointment Tomorrow at {$clinic->clinic_name}";
                $bodyTemplate = "
                    <p>Dear <strong>{patient_name}</strong>,</p>
                    <p>This is a friendly reminder of your upcoming appointment tomorrow:</p>
                    <ul>
                        <li><strong>Date:</strong> {date}</li>
                        <li><strong>Time:</strong> {time}</li>
                        <li><strong>Service:</strong> {service_name}</li>
                        <li><strong>Clinic:</strong> {clinic_name}</li>
                    </ul>
                    <p>Location: {clinic_address}</p>
                    <p>If you need assistance, call us at {clinic_phone}.</p>
                    <p>Best regards,<br>The {clinic_name} Team</p>
                ";
                break;

            default:
                $subject = "Notification from {$clinic->clinic_name}";
                $bodyTemplate = "<p>Hi {patient_name}, you have a new update regarding your appointment at {clinic_name}.</p>";
                break;
        }

        $dateStr = $appointment ? Carbon::parse($appointment->appointment_date)->format('M d, Y') : ($extraData['date'] ?? Carbon::tomorrow()->format('M d, Y'));
        $timeStr = $appointment ? Carbon::parse($appointment->appointment_time)->format('g:i A') : ($extraData['time'] ?? '09:00 AM');
        $serviceName = $appointment?->service?->service_name ?? ($extraData['service_name'] ?? 'Dental Service');
        $ref = $appointment?->reference_number ?? ($extraData['reference'] ?? 'N/A');
        $patientName = $patient->full_name ?? 'Valued Patient';
        $escapedClinic = e($clinic->clinic_name);

        $meta = match ($eventType) {
            'booking_created' => [
                'badge_text' => 'BOOKING REQUEST',
                'headline' => 'Booking request<br />received.',
                'greeting' => "Hello {$patientName},",
                'intro' => "Thank you for requesting an appointment at <strong style=\"color: #0F3E38; font-weight: 600;\">{$escapedClinic}</strong>. Our clinical team is reviewing your schedule and will send confirmation shortly.",
                'card_title' => 'Your booking summary',
                'meta_columns' => [
                    ['label' => 'STATUS', 'value' => 'Pending Review', 'is_pill' => true],
                    ['label' => 'SERVICE', 'value' => $serviceName],
                    ['label' => 'REQUESTED SLOT', 'value' => "{$dateStr} · {$timeStr}"],
                ],
                'footer_question' => 'Need to update this request?',
            ],
            'appointment_approved' => [
                'badge_text' => 'APPOINTMENT CONFIRMATION',
                'headline' => 'Your visit is<br />confirmed.',
                'greeting' => "Hello {$patientName},",
                'intro' => "Your dental appointment at <strong style=\"color: #0F3E38; font-weight: 600;\">{$escapedClinic}</strong> has been approved and confirmed. Please arrive at least 10 minutes early.",
                'card_title' => 'Appointment details',
                'meta_columns' => [
                    ['label' => 'STATUS', 'value' => 'Confirmed', 'is_pill' => true],
                    ['label' => 'SERVICE', 'value' => $serviceName],
                    ['label' => 'SCHEDULE', 'value' => "{$dateStr} · {$timeStr}"],
                ],
                'footer_question' => 'Need to cancel or reschedule?',
            ],
            'appointment_cancelled' => [
                'badge_text' => 'APPOINTMENT UPDATE',
                'headline' => 'Appointment<br />cancelled.',
                'greeting' => "Hello {$patientName},",
                'intro' => "Your scheduled visit (Ref: <strong style=\"color: #0F3E38; font-weight: 600;\">" . e($ref) . "</strong>) at <strong style=\"color: #0F3E38; font-weight: 600;\">{$escapedClinic}</strong> has been cancelled.",
                'card_title' => 'Cancellation details',
                'meta_columns' => [
                    ['label' => 'STATUS', 'value' => 'Cancelled', 'is_pill' => true],
                    ['label' => 'SERVICE', 'value' => $serviceName],
                    ['label' => 'REFERENCE', 'value' => $ref],
                ],
                'footer_question' => 'Would you like to rebook?',
            ],
            'appointment_rescheduled' => [
                'badge_text' => 'SCHEDULE UPDATE',
                'headline' => 'Appointment<br />rescheduled.',
                'greeting' => "Hello {$patientName},",
                'intro' => "Your appointment at <strong style=\"color: #0F3E38; font-weight: 600;\">{$escapedClinic}</strong> has been updated to a new date and time.",
                'card_title' => 'Updated appointment details',
                'meta_columns' => [
                    ['label' => 'STATUS', 'value' => 'Rescheduled', 'is_pill' => true],
                    ['label' => 'SERVICE', 'value' => $serviceName],
                    ['label' => 'NEW SCHEDULE', 'value' => "{$dateStr} · {$timeStr}"],
                ],
                'footer_question' => 'Does this new time work for you?',
            ],
            'appointment_completed' => [
                'badge_text' => 'POST-VISIT CARE',
                'headline' => 'Thank you for<br />visiting us.',
                'greeting' => "Hello {$patientName},",
                'intro' => "Thank you for trusting <strong style=\"color: #0F3E38; font-weight: 600;\">{$escapedClinic}</strong> with your dental care today.",
                'card_title' => 'Visit summary',
                'meta_columns' => [
                    ['label' => 'STATUS', 'value' => 'Completed', 'is_pill' => true],
                    ['label' => 'TREATMENT', 'value' => $serviceName],
                    ['label' => 'VISIT DATE', 'value' => $dateStr],
                ],
                'footer_question' => 'Questions about post-visit care?',
            ],
            'appointment_reminder' => [
                'badge_text' => 'APPOINTMENT REMINDER',
                'headline' => 'See you<br />tomorrow.',
                'greeting' => "Hello {$patientName},",
                'intro' => "This is a friendly reminder of your upcoming dental visit at <strong style=\"color: #0F3E38; font-weight: 600;\">{$escapedClinic}</strong>.",
                'card_title' => 'Upcoming visit details',
                'meta_columns' => [
                    ['label' => 'STATUS', 'value' => 'Upcoming', 'is_pill' => true],
                    ['label' => 'SERVICE', 'value' => $serviceName],
                    ['label' => 'SCHEDULE', 'value' => "{$dateStr} · {$timeStr}"],
                ],
                'footer_question' => 'Need to adjust your appointment?',
            ],
            default => [
                'badge_text' => 'CLINIC NOTIFICATION',
                'headline' => 'Clinic<br />update.',
                'greeting' => "Hello {$patientName},",
                'card_title' => 'Message details',
                'footer_question' => 'Questions about this message?',
            ],
        };

        return [
            'subject' => $this->parseTemplate($subject, $clinic, $patient, $appointment, $extraData),
            'body' => $this->parseTemplate($bodyTemplate, $clinic, $patient, $appointment, $extraData),
            'meta' => $meta,
        ];
    }

    /**
     * Render Messenger message
     */
    public function getMessengerMessage(
        string $eventType,
        Clinic $clinic,
        Patient $patient,
        ?Appointment $appointment,
        array $settings,
        array $extraData = []
    ): string {
        $dateStr = $appointment ? Carbon::parse($appointment->appointment_date)->format('M d, Y') : Carbon::today()->format('M d, Y');
        $timeStr = $appointment ? Carbon::parse($appointment->appointment_time)->format('g:i A') : 'TBD';
        $serviceName = $appointment?->service?->service_name ?? 'Dental Service';
        $ref = $appointment?->reference_number ?? 'N/A';

        return match ($eventType) {
            'booking_created' => "📩 BOOKING RECEIVED!\n━━━━━━━━━━━━━━\n\nHi {$patient->full_name}, your booking request at {$clinic->clinic_name} for {$serviceName} on {$dateStr} at {$timeStr} has been received. Reference: {$ref}. We'll verify and approve it shortly!",
            'appointment_approved' => "✅ APPOINTMENT CONFIRMED!\n━━━━━━━━━━━━━━\n\nYour appointment at {$clinic->clinic_name} has been approved! 😊\n\nReference: {$ref}\nService: {$serviceName}\nDate: {$dateStr}\nTime: {$timeStr}\n" . ($clinic->address ? "📍 Address: {$clinic->address}\n" : "") . ($clinic->contact_number ? "📞 Contact: {$clinic->contact_number}\n" : "") . "\nPlease arrive 10 mins early. See you soon!",
            'appointment_cancelled' => "❌ APPOINTMENT CANCELLED\n━━━━━━━━━━━━━━\n\nYour appointment (Ref: {$ref}) at {$clinic->clinic_name} has been cancelled.\n\n" . ($appointment?->cancellation_reason ? "Reason: {$appointment->cancellation_reason}\n\n" : "") . "If you have questions, call us at {$clinic->contact_number}.",
            'appointment_rescheduled' => "📅 APPOINTMENT RESCHEDULED\n━━━━━━━━━━━━━━\n\nYour appointment at {$clinic->clinic_name} has been updated to {$dateStr} at {$timeStr}. Reference: {$ref}.",
            'appointment_completed' => "🦷 THANK YOU FOR YOUR VISIT!\n━━━━━━━━━━━━━━\n\nThank you for visiting {$clinic->clinic_name} today for {$serviceName}! Have a great day!",
            'appointment_reminder' => "🔔 PAALALA: BUKAS NA ANG INYONG APPOINTMENT!\n━━━━━━━━━━━━━━\n\nHi {$patient->full_name},\n\nPaalala lang po na may dental appointment kayo bukas sa {$clinic->clinic_name}! 😊\n\nReference: {$ref}\nSerbisyo: {$serviceName}\nPetsa: {$dateStr} (Bukas)\nOras: {$timeStr}\n" . ($clinic->address ? "📍 Address: {$clinic->address}\n" : "") . ($clinic->contact_number ? "📞 Contact: {$clinic->contact_number}\n" : "") . "\nMangyaring pumunta 10 minuto bago ang inyong schedule. See you tomorrow!",
            'appointment_reminder_today' => "⏰ PAALALA: MALAPIT NA ANG INYONG APPOINTMENT!\n━━━━━━━━━━━━━━\n\nHi {$patient->full_name},\n\nMalapit na po ang inyong appointment ngayong araw sa {$clinic->clinic_name}! 😊\n\nReference: {$ref}\nSerbisyo: {$serviceName}\nOras: {$timeStr}\n" . ($clinic->address ? "📍 Address: {$clinic->address}\n" : "") . ($clinic->contact_number ? "📞 Telepono: {$clinic->contact_number}\n" : "") . "\nMangyaring pumunta 10-15 minuto bago ang inyong schedule. Ingat po sa biyahe!",
            default => "Update regarding your appointment at {$clinic->clinic_name}.",
        };
    }

    /**
     * Replace standard placeholders with real context data
     */
    public function parseTemplate(
        string $template,
        Clinic $clinic,
        Patient $patient,
        ?Appointment $appointment,
        array $extraData = []
    ): string {
        $dateStr = $appointment ? Carbon::parse($appointment->appointment_date)->format('M d, Y') : ($extraData['date'] ?? Carbon::tomorrow()->format('M d, Y'));
        $timeStr = $appointment ? Carbon::parse($appointment->appointment_time)->format('g:i A') : ($extraData['time'] ?? '09:00 AM');
        $serviceName = $appointment?->service?->service_name ?? ($extraData['service_name'] ?? 'Dental Service');
        $ref = $appointment?->reference_number ?? ($extraData['reference'] ?? 'REF-' . strtoupper(substr(md5(time()), 0, 6)));
        $reason = $appointment?->cancellation_reason ?? ($extraData['reason'] ?? 'Schedule adjustment');
        $replacements = [
            '{patient_name}' => e($patient->full_name ?? 'Valued Patient'),
            '{clinic_name}' => e($clinic->clinic_name),
            '{date}' => e($dateStr),
            '{time}' => e($timeStr),
            '{service_name}' => e($serviceName),
            '{reference}' => e($ref),
            '{reason}' => $reason ? 'Reason: ' . e($reason) . '.' : '',
            '{clinic_phone}' => e($clinic->contact_number ?? 'our clinic desk'),
            '{clinic_address}' => e($clinic->address ?? 'our clinic location'),
            '{queue_number}' => '',
        ];

        return str_replace(array_keys($replacements), array_values($replacements), $template);
    }
}
