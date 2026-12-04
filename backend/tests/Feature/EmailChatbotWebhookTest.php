<?php

namespace Tests\Feature;

use App\Models\{Clinic, ClinicStaff, DentalService, Patient, Tenant};
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class EmailChatbotWebhookTest extends TestCase
{
    use RefreshDatabase;

    private function createTestClinic(string $status = 'active'): array
    {
        $tenant = Tenant::create([
            'tenant_name' => 'Bright Smile Clinic',
            'subdomain' => 'brightsmile',
            'status' => 'active',
        ]);

        $clinic = Clinic::create([
            'tenant_id' => $tenant->id,
            'clinic_name' => 'Bright Smile Dental',
            'owner_name' => 'Dr. Bright',
            'email' => 'clinic@brightsmile.com',
            'contact_number' => '09171234567',
            'address' => 'Makati City, PH',
            'status' => $status,
            'notification_settings' => [
                'email_enabled' => true,
                'email_auto_reply_enabled' => true,
                'email_webhook_secret' => 'emsec_test_secret_12345',
            ],
        ]);

        DentalService::create([
            'clinic_id' => $clinic->id,
            'service_name' => 'Teeth Cleaning',
            'price' => 800,
            'duration_minutes' => 45,
            'category' => 'Preventive',
            'is_active' => true,
            'sort_order' => 1,
        ]);

        $owner = ClinicStaff::create([
            'clinic_id' => $clinic->id,
            'name' => 'Dr. Bright',
            'email' => 'owner@brightsmile.com',
            'password' => Hash::make('password123'),
            'role' => 'owner',
            'is_active' => true,
            'email_verified_at' => now(),
        ]);

        return [$clinic, $owner];
    }

    public function test_inbound_email_webhook_rejects_invalid_secret(): void
    {
        $this->createTestClinic();

        $this->postJson('/api/webhook/email/brightsmile', [
            'from_email' => 'patient@gmail.com',
            'subject' => 'Booking',
            'body' => 'I want to book an appointment',
        ])->assertStatus(403);

        $this->withHeaders(['X-Email-Webhook-Secret' => 'wrong_secret'])
            ->postJson('/api/webhook/email/brightsmile', [
                'from_email' => 'patient@gmail.com',
                'subject' => 'Booking',
                'body' => 'I want to book an appointment',
            ])->assertStatus(403);
    }

    public function test_patient_booking_email_auto_replies_with_portal_link_and_logs_in_email_inbox(): void
    {
        [$clinic, $owner] = $this->createTestClinic();

        $payload = [
            'from_email' => 'Juan Dela Cruz <juan@gmail.com>',
            'subject' => 'Appointment request',
            'body' => 'Hi! I want to book an appointment for next week.',
            'message_id' => 'gmail-msg-001',
        ];

        $res = $this->withHeaders(['X-Email-Webhook-Secret' => 'emsec_test_secret_12345'])
            ->postJson('/api/webhook/email/brightsmile', $payload);

        $res->assertStatus(200)
            ->assertJsonPath('success', true)
            ->assertJsonPath('result.handled', true)
            ->assertJsonPath('result.sent', true)
            ->assertJsonPath('result.intent', 'book_appointment');

        $this->assertStringContainsString('/book/brightsmile', (string) $res->json('result.booking_url'));

        // Duplicate message_id must be ignored
        $dupRes = $this->withHeaders(['X-Email-Webhook-Secret' => 'emsec_test_secret_12345'])
            ->postJson('/api/webhook/email/brightsmile', $payload);
        $dupRes->assertStatus(200)
            ->assertJsonPath('result.handled', false)
            ->assertJsonPath('result.reason', 'duplicate_message_id');

        // Conversation must appear in Dashboard Inbox under Email channel
        Sanctum::actingAs($owner);
        $inboxRes = $this->getJson('/api/dashboard/inbox');
        $inboxRes->assertStatus(200)
            ->assertJsonFragment([
                'email' => 'juan@gmail.com',
                'channel' => 'Email',
            ]);
    }

    public function test_services_inquiry_and_anti_loop_and_suspended_clinic_guards(): void
    {
        [$clinic] = $this->createTestClinic();

        // 1. Tagalog pricing inquiry -> view_services intent
        $svcRes = $this->withHeaders(['X-Email-Webhook-Secret' => 'emsec_test_secret_12345'])
            ->postJson('/api/webhook/email/brightsmile', [
                'from_email' => 'maria@gmail.com',
                'subject' => 'Cleaning',
                'body' => 'Magkano po teeth cleaning?',
                'message_id' => 'gmail-msg-002',
            ]);
        $svcRes->assertStatus(200)
            ->assertJsonPath('result.handled', true)
            ->assertJsonPath('result.intent', 'view_services');

        // 2. Anti-loop guard ignores noreply & clinic's own email
        $this->withHeaders(['X-Email-Webhook-Secret' => 'emsec_test_secret_12345'])
            ->postJson('/api/webhook/email/brightsmile', [
                'from_email' => 'noreply@google.com',
                'subject' => 'Alert',
                'body' => 'I want to book',
            ])->assertStatus(200)
            ->assertJsonPath('result.handled', false)
            ->assertJsonPath('result.reason', 'ignored_automated_or_self_sender');

        $this->withHeaders(['X-Email-Webhook-Secret' => 'emsec_test_secret_12345'])
            ->postJson('/api/webhook/email/brightsmile', [
                'from_email' => 'clinic@brightsmile.com',
                'subject' => 'Re: Booking',
                'body' => 'I want to book',
            ])->assertStatus(200)
            ->assertJsonPath('result.handled', false)
            ->assertJsonPath('result.reason', 'ignored_automated_or_self_sender');

        // 3. Suspended clinic blocks inbound auto-replies
        $clinic->update(['status' => 'suspended']);
        $this->withHeaders(['X-Email-Webhook-Secret' => 'emsec_test_secret_12345'])
            ->postJson('/api/webhook/email/brightsmile', [
                'from_email' => 'pedro@gmail.com',
                'subject' => 'Book',
                'body' => 'I want to book an appointment',
            ])->assertStatus(200)
            ->assertJsonPath('result.handled', false)
            ->assertJsonPath('result.reason', 'clinic_inactive');
    }

    public function test_clinic_owner_can_simulate_email_chatbot_from_settings(): void
    {
        [$clinic, $owner] = $this->createTestClinic();
        Sanctum::actingAs($owner);

        $res = $this->postJson('/api/dashboard/settings/test-email-chatbot', [
            'email' => 'demo.patient@gmail.com',
            'subject' => 'Book checkup',
            'message' => 'Hello, I want to book an appointment please.',
        ]);

        $res->assertStatus(200)
            ->assertJsonPath('success', true)
            ->assertJsonPath('intent', 'book_appointment');

        $this->assertStringContainsString('/book/brightsmile', (string) $res->json('booking_url'));
    }
}
