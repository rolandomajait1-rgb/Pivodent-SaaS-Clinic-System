<?php

namespace App\Services;

use App\Models\Clinic;
use Illuminate\Contracts\Encryption\DecryptException;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Log;

class MailService
{
    /**
     * Safely decrypt a clinic SMTP password, falling back to legacy plaintext values.
     */
    protected function decryptSmtpPassword(?string $raw): string
    {
        if ($raw === null || $raw === '') {
            return '';
        }

        try {
            return Crypt::decryptString($raw);
        } catch (DecryptException) {
            return $raw;
        }
    }

    /**
     * Validate that a custom SMTP host is not a loopback, link-local, metadata, or private IP (SSRF defense).
     */
    public function isAllowedSmtpHost(string $host): bool
    {
        $cleanHost = strtolower(trim($host));
        if ($cleanHost === '' || str_contains($cleanHost, '://') || preg_match('/\s/', $cleanHost)) {
            return false;
        }

        // Strip brackets for IPv6 literals
        $ipCandidate = trim($cleanHost, '[]');

        if (in_array($ipCandidate, ['localhost', 'localhost.localdomain', 'metadata.google.internal'], true)
            || str_ends_with($ipCandidate, '.local')
            || str_ends_with($ipCandidate, '.internal')
        ) {
            return false;
        }

        // Direct IP literal check
        if (filter_var($ipCandidate, FILTER_VALIDATE_IP)) {
            return filter_var($ipCandidate, FILTER_VALIDATE_IP, FILTER_FLAG_NO_PRIV_RANGE | FILTER_FLAG_NO_RES_RANGE) !== false;
        }

        // Resolve hostname and ensure no resolved IP points to private/loopback/reserved ranges
        $resolvedIps = @gethostbynamel($cleanHost);
        if (is_array($resolvedIps) && !empty($resolvedIps)) {
            foreach ($resolvedIps as $ip) {
                if (filter_var($ip, FILTER_VALIDATE_IP, FILTER_FLAG_NO_PRIV_RANGE | FILTER_FLAG_NO_RES_RANGE) === false) {
                    return false;
                }
            }
        }

        return true;
    }

    /**
     * Resolve clinic-specific custom SMTP mailer if enabled and safe.
     *
     * @return array{0: mixed, 1: string} [mailer, fromAddress]
     */
    protected function resolveMailerForClinic(?Clinic $clinic, string $defaultFromAddress): array
    {
        $mailer = Mail::mailer();
        $fromAddress = $defaultFromAddress;

        if (!$clinic) {
            return [$mailer, $fromAddress];
        }

        $settings = $clinic->notification_settings ?? [];
        if (!($settings['smtp_enabled'] ?? false)) {
            return [$mailer, $fromAddress];
        }

        $host = trim((string) ($settings['smtp_host'] ?? ''));
        if (!$this->isAllowedSmtpHost($host)) {
            Log::warning('Blocked unsafe custom SMTP host for clinic', [
                'clinic_id' => $clinic->id,
                'smtp_host' => $host,
            ]);
            throw new \RuntimeException('Invalid or disallowed SMTP host.');
        }

        $mailerName = 'clinic_' . $clinic->id;
        $config = [
            'transport' => 'smtp',
            'host' => $host,
            'port' => (int) ($settings['smtp_port'] ?? 587),
            'encryption' => $settings['smtp_encryption'] ?? 'tls',
            'username' => $settings['smtp_username'] ?? '',
            'password' => $this->decryptSmtpPassword($settings['smtp_password'] ?? ''),
            'timeout' => 10,
            'local_domain' => config('mail.mailers.smtp.local_domain'),
        ];

        config(['mail.mailers.' . $mailerName => $config]);
        if (method_exists(Mail::getFacadeRoot(), 'purge')) {
            Mail::purge($mailerName);
        }

        $mailer = Mail::mailer($mailerName);
        $fromAddress = $settings['smtp_from_address'] ?? $fromAddress;

        return [$mailer, $fromAddress];
    }

    /**
     * Send specialized clinic-branded staff invitation email
     */
    public function sendStaffInvitationEmail(?Clinic $clinic, $staff, string $inviteUrl, string $roleTitle): bool
    {
        $clinicName = $clinic ? $clinic->clinic_name : config('app.name', 'Pivodent');
        $clinicAddress = $clinic && !empty($clinic->address) ? $clinic->address : '';
        $clinicPhone = $clinic?->contact_number ?? '';
        $replyToAddress = $clinic?->email ?? config('mail.from.address', 'noreply@pivodent.com');

        $roleBadgeText = match (strtolower($roleTitle)) {
            'admin', 'admin (restricted)', 'restricted' => 'ADMINISTRATOR INVITATION',
            'dentist', 'doctor' => 'DENTIST INVITATION',
            'dental assistant', 'assistant' => 'DENTAL ASSISTANT INVITATION',
            default => 'STAFF INVITATION',
        };

        $workspaceFeatures = match (strtolower($roleTitle)) {
            'admin', 'admin (restricted)', 'restricted' => [
                'Appointment & Queue Management',
                'Reports & Analytics',
                'Access Control & Staff Management',
            ],
            'dentist', 'doctor' => [
                'Patient EHR & Dental Charting',
                'Clinical SOAP Notes & Prescriptions',
                'Appointment & Queue Schedule',
            ],
            'dental assistant', 'assistant' => [
                'Patient Registration & Vitals',
                'Daily Queue Coordination',
                'Appointment Scheduling',
            ],
            default => [
                'Daily Clinical Queue',
                'Appointments Schedule',
                'Patient Records',
            ],
        };

        $subject = "Invitation to join {$clinicName} as {$roleTitle}";

        try {
            $defaultFrom = config('mail.from.address', 'noreply@pivodent.com');
            $fromName = $clinicName;

            if ($clinic) {
                $settings = $clinic->notification_settings ?? [];
                if (!empty($settings['email_from_name'])) {
                    $fromName = $settings['email_from_name'];
                }
                if (!empty($settings['email_reply_to'])) {
                    $replyToAddress = $settings['email_reply_to'];
                }
            }

            [$mailer, $fromAddress] = $this->resolveMailerForClinic($clinic, $defaultFrom);

            $mailer->send('emails.staff-invitation', [
                'subject' => $subject,
                'clinic_name' => $clinicName,
                'clinic_address' => $clinicAddress,
                'clinic_phone' => $clinicPhone,
                'reply_to_email' => $replyToAddress,
                'staff_name' => $staff->name,
                'staff_email' => $staff->email,
                'to_email' => $staff->email,
                'role_title' => $roleTitle,
                'role_badge_text' => $roleBadgeText,
                'workspace_features' => $workspaceFeatures,
                'invite_url' => $inviteUrl,
            ], function ($message) use ($staff, $subject, $fromName, $fromAddress, $replyToAddress) {
                $message->to($staff->email)
                    ->subject($subject)
                    ->from($fromAddress, $fromName);
                if ($replyToAddress) {
                    $message->replyTo($replyToAddress);
                }
            });

            Log::info("Staff invitation email sent successfully to {$staff->email}");
            return true;
        } catch (\Throwable $e) {
            Log::error('SMTP invitation email dispatch failed: ' . $e->getMessage());
            return false;
        }
    }

    /**
     * Send clinic-branded email notification
     */
    public function sendClinicMail(?Clinic $clinic, string $toEmail, string $subject, string $body, array $meta = []): bool
    {
        $clinicName = $clinic ? $clinic->clinic_name : config('app.name', 'Pivodent');
        return $this->sendEmail($toEmail, $subject, $body, $clinicName, $clinic, $meta);
    }

    /**
     * Send email notification to patient or staff
     */
    public function sendEmail(string $toEmail, string $subject, string $body, string $clinicName = 'Pivodent', ?Clinic $clinic = null, array $meta = []): bool
    {
        Log::info('Preparing to send transactional email', [
            'to' => $toEmail,
            'subject' => $subject,
            'clinic' => $clinicName,
            'has_clinic' => !empty($clinic),
        ]);

        try {
            $defaultFrom = config('mail.from.address', 'noreply@pivodent.com');
            $clinicLogo = null;
            $clinicAddress = null;
            $clinicPhone = null;
            $replyToAddress = null;

            if ($clinic) {
                $clinicLogo = $clinic->logo_url ?? null;
                $clinicAddress = $clinic->address ?? null;
                $clinicPhone = $clinic->contact_number ?? null;
                $settings = $clinic->notification_settings ?? [];

                if (!empty($settings['email_from_name'])) {
                    $clinicName = $settings['email_from_name'];
                } elseif (!empty($clinic->clinic_name)) {
                    $clinicName = $clinic->clinic_name;
                }

                if (!empty($settings['email_reply_to'])) {
                    $replyToAddress = $settings['email_reply_to'];
                } elseif (!empty($clinic->email)) {
                    $replyToAddress = $clinic->email;
                }
            }

            [$mailer, $fromAddress] = $this->resolveMailerForClinic($clinic, $defaultFrom);

            $viewData = array_merge([
                'subject' => $subject,
                'body' => $body,
                'clinic_name' => $clinicName,
                'clinic_logo' => $clinicLogo,
                'clinic_address' => $clinicAddress,
                'clinic_phone' => $clinicPhone,
                'reply_to_email' => $replyToAddress,
            ], $meta);

            $mailer->send('emails.notification', $viewData, function ($message) use ($toEmail, $subject, $clinicName, $fromAddress, $replyToAddress) {
                $message->to($toEmail)
                    ->subject($subject)
                    ->from($fromAddress, $clinicName);
                if ($replyToAddress) {
                    $message->replyTo($replyToAddress);
                }
            });

            Log::info('Email sent successfully');
            return true;
        } catch (\Throwable $e) {
            Log::error('SMTP email dispatch failed', [
                'to' => $toEmail,
                'subject' => $subject,
                'clinic' => $clinicName,
                'error' => $e->getMessage(),
            ]);
            return false;
        }
    }
}
