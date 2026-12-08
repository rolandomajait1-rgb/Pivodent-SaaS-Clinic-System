<?php

namespace Tests\Feature;

use App\Models\{
    Clinic,
    ClinicStaff,
    DentalService,
    FbPageIntegration,
    Patient,
    SubscriptionPlan,
    Tenant,
    User
};
use Carbon\Carbon;
use Database\Seeders\DentalSystemSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\{Hash, Http};
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class ValidationSecurityTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(DentalSystemSeeder::class);
    }

    public function test_public_booking_rejects_cross_tenant_and_inactive_service_id(): void
    {
        $clinicA = Clinic::first();

        $tenantB = Tenant::create(['tenant_name' => 'Other Tenant', 'subdomain' => 'other-clinic']);
        $clinicB = Clinic::create([
            'tenant_id' => $tenantB->id,
            'clinic_name' => 'Clinic B Dental',
            'owner_name' => 'Dr. B',
            'email' => 'b@clinicb.com',
            'contact_number' => '09179998888',
            'address' => 'Cebu City',
            'status' => 'active',
        ]);
        $serviceB = DentalService::create([
            'clinic_id' => $clinicB->id,
            'service_name' => 'Secret Clinic B Implant',
            'price' => 50000,
            'duration_minutes' => 60,
            'is_active' => true,
        ]);

        $inactiveServiceA = DentalService::create([
            'clinic_id' => $clinicA->id,
            'service_name' => 'Archived Service',
            'price' => 1000,
            'duration_minutes' => 30,
            'is_active' => false,
        ]);

        $nextWeekday = Carbon::tomorrow();
        while ($nextWeekday->isSunday()) {
            $nextWeekday->addDay();
        }

        $basePayload = [
            'date' => $nextWeekday->toDateString(),
            'time' => '10:00',
            'name' => 'Test Patient',
            'contact' => '09171112222',
            'address' => '123 Main St',
            'age' => 28,
            'reason' => 'Checkup',
        ];

        // Cross-tenant service_id must fail validation with 422
        $resCross = $this->postJson("/api/public/clinics/{$clinicA->slug}/bookings", array_merge($basePayload, [
            'service_id' => $serviceB->id,
        ]));
        $resCross->assertStatus(422)->assertJsonValidationErrors(['service_id']);

        // Inactive service_id in same clinic must also fail with 422
        $resInactive = $this->postJson("/api/public/clinics/{$clinicA->slug}/bookings", array_merge($basePayload, [
            'service_id' => $inactiveServiceA->id,
        ]));
        $resInactive->assertStatus(422)->assertJsonValidationErrors(['service_id']);
    }

    public function test_unauthenticated_public_booking_does_not_overwrite_existing_patient_identity_and_appends_notes(): void
    {
        Http::fake();
        $clinic = Clinic::first();
        $service = DentalService::where('clinic_id', $clinic->id)->where('is_active', true)->first();

        $patient = Patient::create([
            'clinic_id' => $clinic->id,
            'full_name' => 'Original Patient',
            'contact_number' => '09175554444',
            'email' => 'verified@example.com',
            'fb_messenger_id' => 'original_psid_123',
            'birth_date' => '1995-05-15',
            'notes' => 'Original clinical note',
        ]);

        $nextWeekday = Carbon::tomorrow();
        while ($nextWeekday->isSunday()) {
            $nextWeekday->addDay();
        }

        $res = $this->postJson("/api/public/clinics/{$clinic->slug}/bookings", [
            'service_id' => $service->id,
            'date' => $nextWeekday->toDateString(),
            'time' => '09:00',
            'name' => 'Attacker Name',
            'contact' => '09175554444',
            'email' => 'attacker@evil.com',
            'sender_id' => 'attacker_psid_999',
            'birth_date' => '2000-01-01',
            'address' => '999 Hack St',
            'age' => 26,
            'reason' => 'Cleaning',
            'occupation' => 'Engineer',
        ]);

        $res->assertStatus(200);

        $patient->refresh();
        $this->assertEquals('verified@example.com', $patient->email);
        $this->assertEquals('original_psid_123', $patient->fb_messenger_id);
        $this->assertEquals('1995-05-15', Carbon::parse($patient->birth_date)->toDateString());
        $this->assertStringContainsString('Original clinical note', $patient->notes);
        $this->assertStringContainsString('Occupation: Engineer', $patient->notes);
    }

    public function test_public_endpoints_return_422_on_malformed_dates_and_array_query_params(): void
    {
        $clinic = Clinic::first();
        $service = DentalService::where('clinic_id', $clinic->id)->where('is_active', true)->first();

        // Invalid month on slots
        $this->getJson("/api/public/clinics/{$clinic->slug}/slots?month=2026-99")
            ->assertStatus(422)
            ->assertJsonValidationErrors(['month']);

        // Invalid date on slots
        $this->getJson("/api/public/clinics/{$clinic->slug}/slots?date=not-a-date")
            ->assertStatus(422)
            ->assertJsonValidationErrors(['date']);

        // Array query param on lookupAppointment must return 422, not 500
        $this->getJson("/api/public/clinics/{$clinic->slug}/appointments/lookup?query[]=abc")
            ->assertStatus(422)
            ->assertJsonValidationErrors(['query']);

        // Future birth_date on booking must return 422
        $nextWeekday = Carbon::tomorrow();
        while ($nextWeekday->isSunday()) {
            $nextWeekday->addDay();
        }
        $this->postJson("/api/public/clinics/{$clinic->slug}/bookings", [
            'service_id' => $service->id,
            'date' => $nextWeekday->toDateString(),
            'time' => '10:30',
            'name' => 'Future Baby',
            'contact' => '09178889999',
            'address' => 'Manila',
            'age' => 20,
            'reason' => 'Checkup',
            'birth_date' => now()->addYear()->toDateString(),
        ])->assertStatus(422)->assertJsonValidationErrors(['birth_date']);
    }

    public function test_dashboard_appointment_time_and_analytics_dates_return_422_on_malformed_inputs(): void
    {
        $owner = ClinicStaff::where('email', 'doctor@happysmiles.com')->first();
        $service = DentalService::where('clinic_id', $owner->clinic_id)->first();
        Sanctum::actingAs($owner);

        // Invalid time format returns 422 instead of Carbon 500
        $this->postJson('/api/dashboard/appointments', [
            'patient_name' => 'Walk In',
            'phone' => '09170000123',
            'service_id' => $service->id,
            'date' => now()->addDay()->toDateString(),
            'time' => 'invalid-time',
        ])->assertStatus(422)->assertJsonValidationErrors(['time']);

        // Invalid analytics start_date/end_date returns 422 instead of 500
        $this->getJson('/api/dashboard/analytics?start_date=not-a-date&end_date=2026-01-01')
            ->assertStatus(422)
            ->assertJsonValidationErrors(['start_date']);
    }

    public function test_services_reject_negative_price_and_out_of_bounds_duration(): void
    {
        $owner = ClinicStaff::where('email', 'doctor@happysmiles.com')->first();
        Sanctum::actingAs($owner);

        $this->postJson('/api/dashboard/services', [
            'service_name' => 'Negative Service',
            'price' => -500,
            'duration_minutes' => 30,
        ])->assertStatus(422)->assertJsonValidationErrors(['price']);

        $this->postJson('/api/dashboard/services', [
            'service_name' => 'Too Short Service',
            'price' => 500,
            'duration_minutes' => 1,
        ])->assertStatus(422)->assertJsonValidationErrors(['duration_minutes']);
    }

    public function test_staff_validation_duplicate_email_422_missing_or_cross_tenant_404_and_origin_ignored(): void
    {
        $owner = ClinicStaff::where('email', 'doctor@happysmiles.com')->first();
        Sanctum::actingAs($owner);

        // Short 6-char password rejected (min:8 enforced)
        $this->postJson('/api/dashboard/staff', [
            'name' => 'Short Pass',
            'email' => 'shortpass@happysmiles.com',
            'role' => 'Dentist',
            'password' => '123456',
        ])->assertStatus(422)->assertJsonValidationErrors(['password']);

        // Origin header poisoning must NOT affect invite_url
        config(['app.frontend_url' => 'https://app.pivodent.com']);
        $createRes = $this->withHeaders(['Origin' => 'https://evil-phishing.example'])
            ->postJson('/api/dashboard/staff', [
                'name' => 'Dr. Safe Invite',
                'email' => 'safe.invite@happysmiles.com',
                'role' => 'Dentist',
            ]);
        $createRes->assertStatus(201);
        $this->assertStringStartsWith('https://app.pivodent.com/accept-invite?', $createRes->json('staff.invite_url'));
        $staffId = $createRes->json('staff.id');

        // Duplicate email on update returns 422 (case-insensitive)
        $this->putJson("/api/dashboard/staff/{$staffId}", [
            'name' => 'Dr. Safe Invite',
            'email' => 'DOCTOR@HAPPYSMILES.COM',
            'role' => 'Dentist',
        ])->assertStatus(422)->assertJsonValidationErrors(['email']);

        // Missing staff returns 404
        $this->putJson('/api/dashboard/staff/999999', [
            'name' => 'Ghost',
            'email' => 'ghost@happysmiles.com',
            'role' => 'Staff',
        ])->assertStatus(404);

        $this->deleteJson('/api/dashboard/staff/999999')->assertStatus(404);
    }

    public function test_superadmin_save_plan_handles_omitted_nullable_limits_and_unique_plan_code(): void
    {
        $admin = User::create([
            'name' => 'Super Admin',
            'email' => 'super.validation@test.com',
            'password' => Hash::make('secret123'),
        ]);
        $admin->is_superadmin = true;
        $admin->save();

        Sanctum::actingAs($admin);

        // Create plan without appointment_limit and staff_limit (should not throw Undefined array key)
        $res = $this->postJson('/api/superadmin/plans', [
            'plan_name' => 'Unlimited Enterprise',
            'plan_code' => 'UNLIM_ENT',
            'monthly_price' => 4999,
            'features' => ['all_features'],
        ]);
        $res->assertStatus(200)->assertJsonPath('success', true);
        $planId = $res->json('plan.id');

        // Updating same plan with same plan_code succeeds
        $this->postJson('/api/superadmin/plans', [
            'id' => $planId,
            'plan_name' => 'Unlimited Enterprise Plus',
            'plan_code' => 'UNLIM_ENT',
            'monthly_price' => 5999,
            'features' => ['all_features'],
        ])->assertStatus(200);

        // Creating another plan with duplicate plan_code fails with 422
        $this->postJson('/api/superadmin/plans', [
            'plan_name' => 'Duplicate Plan',
            'plan_code' => 'UNLIM_ENT',
            'monthly_price' => 1000,
            'features' => ['basic'],
        ])->assertStatus(422)->assertJsonValidationErrors(['plan_code']);
    }

    public function test_webhook_verify_hardening_and_payload_validation(): void
    {
        config(['services.facebook.webhook_verify_token' => null]);
        FbPageIntegration::query()->update(['webhook_verify_token' => '']);

        // Hardcoded fallback token must be rejected
        $this->get('/api/webhook?hub_mode=subscribe&hub_verify_token=dental_appointment_webhook_token&hub_challenge=abc')
            ->assertStatus(403);

        // Empty token must be rejected even when DB has empty webhook_verify_token
        $this->get('/api/webhook?hub_mode=subscribe&hub_verify_token=&hub_challenge=abc')
            ->assertStatus(403);

        // Valid configured token returns text/plain challenge
        config(['services.facebook.webhook_verify_token' => 'real_secure_token_xyz']);
        $okRes = $this->get('/api/webhook?hub_mode=subscribe&hub_verify_token=real_secure_token_xyz&hub_challenge=challenge_999');
        $okRes->assertStatus(200);
        $this->assertStringContainsString('text/plain', (string) $okRes->headers->get('Content-Type'));
        $this->assertEquals('challenge_999', $okRes->getContent());

        // Malformed POST webhook payload returns 422 cleanly without crashing worker
        $this->postJson('/api/webhook', [
            'object' => 'page',
            'entry' => [['messaging' => 'not-an-array']],
        ])->assertStatus(422)->assertJsonValidationErrors(['entry.0.id', 'entry.0.messaging']);
    }

    public function test_dashboard_update_patient_endpoint_and_tenant_isolation(): void
    {
        $owner = ClinicStaff::where('email', 'doctor@happysmiles.com')->first();
        $patient = Patient::create([
            'clinic_id' => $owner->clinic_id,
            'full_name' => 'Old Name',
            'contact_number' => '09171230000',
        ]);

        $tenantB = Tenant::create(['tenant_name' => 'Tenant B2', 'subdomain' => 'tenant-b2']);
        $clinicB = Clinic::create([
            'tenant_id' => $tenantB->id,
            'clinic_name' => 'Clinic B2',
            'owner_name' => 'Owner B2',
            'email' => 'ownerb2@test.com',
            'contact_number' => '09170000000',
            'address' => 'Davao',
        ]);
        $otherPatient = Patient::create([
            'clinic_id' => $clinicB->id,
            'full_name' => 'Other Clinic Patient',
            'contact_number' => '09179990000',
        ]);

        Sanctum::actingAs($owner);

        // Valid update succeeds
        $this->putJson("/api/dashboard/patients/{$patient->id}", [
            'full_name' => 'Updated Patient Name',
            'contact_number' => '09171230001',
            'email' => 'updated@example.com',
            'age' => 34,
            'birth_date' => '1992-01-10',
        ])->assertStatus(200)->assertJsonPath('patient.full_name', 'Updated Patient Name');

        // Invalid age rejected with 422
        $this->putJson("/api/dashboard/patients/{$patient->id}", [
            'full_name' => 'Updated Patient Name',
            'contact_number' => '09171230001',
            'age' => 250,
        ])->assertStatus(422)->assertJsonValidationErrors(['age']);

        // Cross-tenant patient update returns 404
        $this->putJson("/api/dashboard/patients/{$otherPatient->id}", [
            'full_name' => 'Hacked Name',
            'contact_number' => '09179990000',
        ])->assertStatus(404);
    }

    public function test_profile_settings_subscription_prescription_inbox_notifications_and_user_fillable(): void
    {
        $owner = ClinicStaff::where('email', 'doctor@happysmiles.com')->first();
        Sanctum::actingAs($owner);

        // Profile rejects javascript: avatar_url and invalid website
        $this->putJson('/api/dashboard/auth/profile', [
            'name' => $owner->name,
            'email' => $owner->email,
            'avatar_url' => 'javascript:alert(1)',
            'website' => 'ftp://bad.example',
        ])->assertStatus(422)->assertJsonValidationErrors(['avatar_url', 'website']);

        // Settings rejects invalid email, javascript logo_url, and out-of-range smtp_port
        $this->postJson('/api/dashboard/settings', [
            'clinic_name' => 'Happy Smiles',
            'contact_number' => '09171234567',
            'address' => 'Makati',
            'email' => 'not-an-email',
            'logo_url' => 'javascript:alert(1)',
            'notification_settings' => [
                'smtp_port' => 99999,
            ],
        ])->assertStatus(422)->assertJsonValidationErrors(['email', 'logo_url', 'notification_settings.smtp_port']);

        // Subscription changePlan rejects inactive plan
        SubscriptionPlan::create([
            'plan_name' => 'Legacy Inactive',
            'plan_code' => 'LEGACY_OFF',
            'monthly_price' => 500,
            'features' => ['basic'],
            'is_active' => false,
        ]);
        $this->postJson('/api/dashboard/subscription/change-plan', [
            'plan_code' => 'LEGACY_OFF',
        ])->assertStatus(422)->assertJsonValidationErrors(['plan_code']);

        // Prescription requires dentist/doctor RBAC (403 for non-dentist owner) and rejects empty items (422)
        $patient = Patient::create([
            'clinic_id' => $owner->clinic_id,
            'full_name' => 'Rx Patient',
            'contact_number' => '09173334444',
        ]);
        $this->postJson("/api/dashboard/patients/{$patient->id}/prescriptions", [
            'prescription_date' => now()->toDateString(),
            'doctor_name' => 'Dr. Test',
            'items' => [],
        ])->assertStatus(403);

        $dentist = ClinicStaff::create([
            'clinic_id' => $owner->clinic_id,
            'name' => 'Dr. Rx Validator',
            'email' => 'rx-validator@happysmiles.com',
            'password' => Hash::make('Password123!'),
            'role' => 'doctor',
            'permissions' => ['role_title' => 'Dentist'],
            'is_active' => true,
            'email_verified_at' => now(),
        ]);
        Sanctum::actingAs($dentist);
        $this->postJson("/api/dashboard/patients/{$patient->id}/prescriptions", [
            'prescription_date' => now()->toDateString(),
            'doctor_name' => 'Dr. Test',
            'items' => [],
        ])->assertStatus(422)->assertJsonValidationErrors(['items']);
        Sanctum::actingAs($owner);

        // Inbox reply rejects invalid conversation_id format (422) and nonexistent conversation (404)
        $this->postJson('/api/dashboard/inbox/reply', [
            'conversation_id' => 'invalid_format',
            'message' => 'Hello',
        ])->assertStatus(422)->assertJsonValidationErrors(['conversation_id']);

        $this->postJson('/api/dashboard/inbox/reply', [
            'conversation_id' => 'patient_999999',
            'message' => 'Hello',
        ])->assertStatus(404);

        // Notification markAsRead rejects invalid ID
        $this->postJson('/api/dashboard/notifications/bad$id!/read')
            ->assertStatus(422);

        // Google login fails closed when client_id is empty or email_verified is false
        config(['services.google.client_id' => '']);
        Http::fake([
            'https://oauth2.googleapis.com/tokeninfo*' => Http::response([
                'aud' => 'some-client',
                'email' => $owner->email,
                'email_verified' => 'true',
            ], 200),
        ]);
        $this->postJson('/api/dashboard/auth/google-login', [
            'credential' => 'fake-token',
        ])->assertStatus(400);

        // User mass-assignment cannot set is_superadmin
        $normalUser = User::create([
            'name' => 'Attempted Escalation',
            'email' => 'escalation@test.com',
            'password' => Hash::make('secret123'),
            'is_superadmin' => true,
        ]);
        $normalUser->refresh();
        $this->assertFalse((bool) $normalUser->is_superadmin);
    }

    public function test_email_verification_hashing_expiry_and_pending_email_change(): void
    {
        // 1. Registration stores hashed verification token + 24h expiry & normalizes email to lowercase
        $this->postJson('/api/dashboard/auth/register', [
            'clinic_name' => 'Verify Clinic',
            'owner_name' => 'Dr. Verify',
            'email' => 'VerifyOwner@Example.COM',
            'password' => 'StrongPass123',
            'password_confirmation' => 'StrongPass123',
            'contact_number' => '09171234567',
            'address' => '123 Verify St',
        ])->assertStatus(201)->assertJsonPath('email', 'verifyowner@example.com');

        $staff = ClinicStaff::where('email', 'verifyowner@example.com')->first();
        $this->assertNotNull($staff);
        $this->assertNull($staff->email_verified_at);
        $this->assertNotNull($staff->verification_token);
        $this->assertEquals(64, strlen($staff->verification_token));
        $this->assertNotNull($staff->verification_token_expires_at);
        $this->assertTrue($staff->verification_token_expires_at->isFuture());

        // 2. Unverified login is blocked with requires_verification (case-insensitive email)
        $this->postJson('/api/dashboard/auth/login', [
            'email' => 'VERIFYOWNER@EXAMPLE.COM',
            'password' => 'StrongPass123',
        ])->assertStatus(403)->assertJsonPath('requires_verification', true);

        // 3. Expired token is rejected with 400 expired=true
        $plainExpired = 'expired_plain_token_1234567890';
        $staff->update([
            'verification_token' => hash('sha256', $plainExpired),
            'verification_token_expires_at' => now()->subMinute(),
        ]);
        $this->postJson('/api/dashboard/auth/verify-email', [
            'token' => $plainExpired,
        ])->assertStatus(400)->assertJsonPath('expired', true);

        // 4. Valid token activates account & verifies email
        $plainValid = 'valid_plain_token_1234567890';
        $staff->update([
            'verification_token' => hash('sha256', $plainValid),
            'verification_token_expires_at' => now()->addHours(24),
        ]);
        $this->postJson('/api/dashboard/auth/verify-email', [
            'token' => $plainValid,
        ])->assertStatus(200)->assertJsonPath('verified', true);

        $staff->refresh();
        $this->assertTrue($staff->is_active);
        $this->assertNotNull($staff->email_verified_at);
        $this->assertNull($staff->verification_token);

        // 5. Changing email in profile stores pending_email instead of immediately overwriting email
        Sanctum::actingAs($staff);
        $this->putJson('/api/dashboard/auth/profile', [
            'name' => 'Dr. Verify',
            'email' => 'NewEmail@Example.COM',
        ])->assertStatus(200)
            ->assertJsonPath('email_verification_pending', true)
            ->assertJsonPath('pending_email', 'newemail@example.com');

        $staff->refresh();
        $this->assertEquals('verifyowner@example.com', $staff->email);
        $this->assertEquals('newemail@example.com', $staff->pending_email);

        // 6. Confirming the pending email token completes the email switch
        $plainEmailChange = 'confirm_new_email_token_987654';
        $staff->update([
            'verification_token' => hash('sha256', $plainEmailChange),
            'verification_token_expires_at' => now()->addHours(24),
        ]);
        $this->postJson('/api/dashboard/auth/verify-email', [
            'token' => $plainEmailChange,
        ])->assertStatus(200)
            ->assertJsonPath('verified', true)
            ->assertJsonPath('email_changed', true)
            ->assertJsonPath('user.email', 'newemail@example.com');

        $staff->refresh();
        $this->assertEquals('newemail@example.com', $staff->email);
        $this->assertNull($staff->pending_email);
    }

    public function test_smtp_password_encrypted_redacted_and_svg_logo_rejected(): void
    {
        $owner = ClinicStaff::where('email', 'doctor@happysmiles.com')->first();
        Sanctum::actingAs($owner);

        // 1. SVG data URI is rejected
        $this->postJson('/api/dashboard/settings', [
            'clinic_name' => 'Happy Smiles',
            'contact_number' => '09171234567',
            'address' => 'Makati City',
            'logo_url' => 'data:image/svg+xml;base64,' . base64_encode('<svg onload="alert(1)"/>'),
        ])->assertStatus(422)->assertJsonValidationErrors(['logo_url']);

        // 2. Saving smtp_password encrypts it at rest and redacts it from JSON response
        $saveRes = $this->postJson('/api/dashboard/settings', [
            'clinic_name' => 'Happy Smiles',
            'contact_number' => '09171234567',
            'address' => 'Makati City',
            'notification_settings' => [
                'smtp_enabled' => true,
                'smtp_host' => 'smtp.mailprovider.com',
                'smtp_port' => 587,
                'smtp_username' => 'mailer@happysmiles.com',
                'smtp_password' => 'SuperSecretSmtpPass!',
                'smtp_encryption' => 'tls',
            ],
        ])->assertStatus(200);

        $saveRes->assertJsonPath('clinic.notification_settings.has_smtp_password', true);
        $this->assertArrayNotHasKey('smtp_password', $saveRes->json('clinic.notification_settings'));

        // Verify stored DB value is encrypted (not plaintext)
        $clinic = Clinic::find($owner->clinic_id);
        $storedEncrypted = $clinic->notification_settings['smtp_password'] ?? '';
        $this->assertNotEmpty($storedEncrypted);
        $this->assertNotEquals('SuperSecretSmtpPass!', $storedEncrypted);
        $this->assertEquals('SuperSecretSmtpPass!', \Illuminate\Support\Facades\Crypt::decryptString($storedEncrypted));

        // 3. Updating settings without smtp_password preserves the existing encrypted password
        $this->postJson('/api/dashboard/settings', [
            'clinic_name' => 'Happy Smiles Updated',
            'contact_number' => '09171234567',
            'address' => 'Makati City',
            'notification_settings' => [
                'smtp_host' => 'smtp.mailprovider.com',
            ],
        ])->assertStatus(200)->assertJsonPath('clinic.notification_settings.has_smtp_password', true);

        $clinic->refresh();
        $this->assertEquals('SuperSecretSmtpPass!', \Illuminate\Support\Facades\Crypt::decryptString($clinic->notification_settings['smtp_password']));

        // 4. GET /api/dashboard/settings also redacts smtp_password
        $getRes = $this->getJson('/api/dashboard/settings')->assertStatus(200);
        $this->assertArrayNotHasKey('smtp_password', $getRes->json('notification_settings'));
        $getRes->assertJsonPath('notification_settings.has_smtp_password', true);
    }

    public function test_staff_double_booking_prevented_and_cancellation_frees_slot(): void
    {
        $owner = ClinicStaff::where('email', 'doctor@happysmiles.com')->first();
        Sanctum::actingAs($owner);

        $service = DentalService::where('clinic_id', $owner->clinic_id)->first();
        $slot = \App\Models\CalendarSlot::where('clinic_id', $owner->clinic_id)
            ->where('status', 'available')
            ->firstOrFail();

        $date = $slot->slot_date instanceof \Carbon\Carbon
            ? $slot->slot_date->toDateString()
            : \Carbon\Carbon::parse($slot->slot_date)->toDateString();
        $time = \Carbon\Carbon::parse($slot->slot_time)->format('H:i');

        // 1. First booking succeeds and marks slot as booked
        $first = $this->postJson('/api/dashboard/appointments', [
            'patient_name' => 'Alice First',
            'phone' => '09171110001',
            'service_id' => $service->id,
            'date' => $date,
            'time' => $time,
        ])->assertStatus(200);

        $apptId = $first->json('appointment.id');
        $slot->refresh();
        $this->assertEquals('booked', $slot->status);
        $this->assertEquals($apptId, $slot->appointment_id);

        // 2. Second booking on the same slot returns 409 Conflict instead of overwriting
        $this->postJson('/api/dashboard/appointments', [
            'patient_name' => 'Bob Second',
            'phone' => '09171110002',
            'service_id' => $service->id,
            'date' => $date,
            'time' => $time,
        ])->assertStatus(409);

        // 3. Cancelling the first appointment frees the calendar slot
        $this->postJson("/api/dashboard/appointments/{$apptId}/status", [
            'status' => 'Cancelled',
            'cancellation_reason' => 'Patient rescheduled',
        ])->assertStatus(200);

        $slot->refresh();
        $this->assertEquals('available', $slot->status);
        $this->assertNull($slot->appointment_id);
    }

    public function test_staff_soft_deletes_preserve_record_and_revoke_access(): void
    {
        $owner = ClinicStaff::where('email', 'doctor@happysmiles.com')->first();
        $dentist = ClinicStaff::create([
            'clinic_id' => $owner->clinic_id,
            'name' => 'Dr. Soft Delete',
            'email' => 'softdelete@happysmiles.com',
            'password' => Hash::make('Password123!'),
            'role' => 'doctor',
            'is_active' => true,
            'email_verified_at' => now(),
        ]);

        Sanctum::actingAs($owner);
        $this->deleteJson("/api/dashboard/staff/{$dentist->id}")
            ->assertStatus(200)
            ->assertJsonPath('success', true);

        // Excluded from active queries, preserved in withTrashed()
        $this->assertNull(ClinicStaff::find($dentist->id));
        $trashed = ClinicStaff::withTrashed()->find($dentist->id);
        $this->assertNotNull($trashed);
        $this->assertNotNull($trashed->deleted_at);
        $this->assertFalse((bool) $trashed->is_active);
    }

    public function test_cors_production_disables_wildcard_patterns_and_routes_are_cacheable(): void
    {
        // 1. Verify no application routes (excluding Laravel's internal /up and storage routes) use Closures
        foreach (\Illuminate\Support\Facades\Route::getRoutes() as $route) {
            if (in_array($route->uri(), ['up', 'storage/{path}'], true)) {
                continue;
            }
            $action = $route->getAction('uses');
            $this->assertNotInstanceOf(\Closure::class, $action, "Route [{$route->uri()}] uses a Closure and breaks route:cache.");
        }

        // 2. Verify CORS config has no wildcard patterns in non-local environments (testing/production)
        $corsConfig = require base_path('config/cors.php');
        $this->assertSame([], $corsConfig['allowed_origins_patterns']);

        // 3. Verify MailService SSRF host validator blocks private/loopback/metadata IPs
        $mailService = resolve(\App\Services\MailService::class);
        $this->assertFalse($mailService->isAllowedSmtpHost('127.0.0.1'));
        $this->assertFalse($mailService->isAllowedSmtpHost('169.254.169.254'));
        $this->assertFalse($mailService->isAllowedSmtpHost('10.0.0.1'));
        $this->assertFalse($mailService->isAllowedSmtpHost('localhost'));
        $this->assertTrue($mailService->isAllowedSmtpHost('smtp.gmail.com'));
    }

    public function test_trial_clinic_with_active_trial_subscription_passes_has_active_subscription(): void
    {
        $tenant = Tenant::create(['tenant_name' => 'Trial Clinic Tenant', 'subdomain' => 'trial-clinic-test']);
        $clinic = Clinic::create([
            'tenant_id' => $tenant->id,
            'clinic_name' => 'Trial Smiles Dental',
            'owner_name' => 'Dr. Trial',
            'email' => 'trial@smiles.test',
            'contact_number' => '09175550001',
            'address' => 'Manila',
            'status' => 'trial',
        ]);

        $plan = SubscriptionPlan::first();
        $subscription = \App\Models\Subscription::create([
            'clinic_id' => $clinic->id,
            'subscription_plan_id' => $plan->id,
            'status' => 'trial',
            'start_date' => now(),
            'end_date' => now()->addDays(30),
            'trial_ends_at' => now()->addDays(30),
        ]);

        // Unexpired trial clinic must be allowed to use chatbot / services
        $this->assertTrue($clinic->fresh()->hasActiveSubscription());

        // Expired trial must be blocked
        $subscription->update(['trial_ends_at' => now()->subDay()]);
        $this->assertFalse($clinic->fresh()->hasActiveSubscription());

        // Suspended clinic must be blocked even if subscription dates are valid
        $subscription->update(['status' => 'active', 'trial_ends_at' => null, 'end_date' => now()->addDays(30)]);
        $clinic->update(['status' => 'suspended']);
        $this->assertFalse($clinic->fresh()->hasActiveSubscription());
    }

    public function test_register_rolls_back_when_verification_email_fails_and_blocks_trashed_or_clinic_emails(): void
    {
        // 1. Mock MailService failure during registration
        $failingMail = \Mockery::mock(\App\Services\MailService::class);
        $failingMail->shouldReceive('sendEmail')->once()->andReturn(false);
        $this->app->instance(\App\Services\MailService::class, $failingMail);

        $payload = [
            'clinic_name' => 'Rollback Dental',
            'owner_name' => 'Dr. Rollback',
            'email' => 'rollback@example.com',
            'password' => 'StrongPass123!',
            'password_confirmation' => 'StrongPass123!',
            'contact_number' => '09171234567',
            'address' => 'Makati City',
        ];

        $this->postJson('/api/dashboard/auth/register', $payload)
            ->assertStatus(503)
            ->assertJsonPath('verification_email_sent', false)
            ->assertJsonPath('requires_verification', false);

        // User/clinic must NOT be stranded in DB after email failure
        $this->assertNull(ClinicStaff::withTrashed()->where('email', 'rollback@example.com')->first());
        $this->assertNull(Clinic::withTrashed()->where('email', 'rollback@example.com')->first());

        // 2. Retrying registration once MailService succeeds works with the same email
        $passingMail = \Mockery::mock(\App\Services\MailService::class);
        $passingMail->shouldReceive('sendEmail')->once()->andReturn(true);
        $this->app->instance(\App\Services\MailService::class, $passingMail);

        $this->postJson('/api/dashboard/auth/register', $payload)
            ->assertStatus(201)
            ->assertJsonPath('verification_email_sent', true);

        // 3. Soft-deleted staff email still returns clean 422 instead of DB unique violation 500
        $createdStaff = ClinicStaff::where('email', 'rollback@example.com')->firstOrFail();
        $createdStaff->delete();

        $this->postJson('/api/dashboard/auth/register', $payload)
            ->assertStatus(422)
            ->assertJsonValidationErrors(['email']);
    }

    public function test_resend_verification_returns_503_when_email_dispatch_fails(): void
    {
        $clinic = Clinic::first();
        ClinicStaff::create([
            'clinic_id' => $clinic->id,
            'name' => 'Unverified Owner',
            'email' => 'unverified.resend@example.com',
            'password' => Hash::make('Password123!'),
            'role' => 'owner',
            'is_active' => false,
            'email_verified_at' => null,
        ]);

        $failingMail = \Mockery::mock(\App\Services\MailService::class);
        $failingMail->shouldReceive('sendEmail')->once()->andReturn(false);
        $this->app->instance(\App\Services\MailService::class, $failingMail);

        $this->postJson('/api/dashboard/auth/resend-verification', [
            'email' => 'unverified.resend@example.com',
        ])->assertStatus(503)
            ->assertJsonPath('verification_email_sent', false);
    }

    public function test_google_login_activates_unverified_owner_but_blocks_admin_deactivated_staff(): void
    {
        $clinic = Clinic::first();
        config(['services.google.client_id' => 'test-google-client-id']);

        $unverifiedOwner = ClinicStaff::create([
            'clinic_id' => $clinic->id,
            'name' => 'Dr. Google Pending',
            'email' => 'google.pending@example.com',
            'password' => Hash::make('Password123!'),
            'role' => 'owner',
            'is_active' => false,
            'email_verified_at' => null,
        ]);

        $deactivatedStaff = ClinicStaff::create([
            'clinic_id' => $clinic->id,
            'name' => 'Deactivated Staff',
            'email' => 'deactivated.google@example.com',
            'password' => Hash::make('Password123!'),
            'role' => 'staff',
            'is_active' => false,
            'email_verified_at' => now(),
        ]);

        Http::fake([
            'https://oauth2.googleapis.com/tokeninfo*pending-token*' => Http::response([
                'aud' => 'test-google-client-id',
                'email' => 'GOOGLE.PENDING@example.com',
                'email_verified' => 'true',
            ], 200),
            'https://oauth2.googleapis.com/tokeninfo*deactivated-token*' => Http::response([
                'aud' => 'test-google-client-id',
                'email' => 'deactivated.google@example.com',
                'email_verified' => 'true',
            ], 200),
        ]);

        // Unverified registered owner can activate and sign in via Google
        $this->postJson('/api/dashboard/auth/google-login', [
            'credential' => 'pending-token',
        ])->assertStatus(200)
            ->assertJsonStructure(['token', 'user', 'clinic']);

        $unverifiedOwner->refresh();
        $this->assertTrue($unverifiedOwner->is_active);
        $this->assertNotNull($unverifiedOwner->email_verified_at);

        // Verified but admin-deactivated staff remains blocked (403)
        $this->postJson('/api/dashboard/auth/google-login', [
            'credential' => 'deactivated-token',
        ])->assertStatus(403);
    }

    public function test_superadmin_login_is_case_insensitive_and_mail_service_supports_brevo_http_api(): void
    {
        $admin = User::create([
            'name' => 'Case Admin',
            'email' => 'case.super@pivodent.io',
            'password' => Hash::make('SecretPass123!'),
        ]);
        $admin->is_superadmin = true;
        $admin->save();

        $this->postJson('/api/superadmin/auth/login', [
            'email' => 'CASE.SUPER@pivodent.io',
            'password' => 'SecretPass123!',
        ])->assertStatus(200)
            ->assertJsonStructure(['token', 'user']);

        // Brevo HTTP API dispatch when BREVO_API_KEY is configured
        config([
            'services.brevo.api_key' => 'xkeysib-test-key',
            'mail.from.address' => 'verified@pivodent.com',
        ]);
        Http::fake([
            'https://api.brevo.com/v3/smtp/email' => Http::response(['messageId' => '<msg-123>'], 201),
        ]);

        $mailService = resolve(\App\Services\MailService::class);
        $sent = $mailService->sendEmail('patient@example.com', 'Brevo Test', '<p>Hello</p>');
        $this->assertTrue($sent);

        Http::assertSent(function ($request) {
            return $request->url() === 'https://api.brevo.com/v3/smtp/email'
                && $request->hasHeader('api-key', 'xkeysib-test-key')
                && $request['sender']['email'] === 'verified@pivodent.com';
        });
    }
}
