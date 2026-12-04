<?php

namespace Tests\Feature;

use App\Models\{User, ClinicStaff, Tenant, Clinic, SubscriptionPlan, Subscription, AuditLog};
use Tests\TestCase;
use Laravel\Sanctum\Sanctum;
use Illuminate\Support\Facades\Hash;
use Illuminate\Foundation\Testing\RefreshDatabase;

class SuperadminTest extends TestCase
{
    use RefreshDatabase;

    public function test_superadmin_can_login_successfully(): void
    {
        // Create a superadmin user
        $admin = User::create([
            'name' => 'Admin User',
            'email' => 'admin@test.com',
            'password' => Hash::make('secret123'),
        ]);
        $admin->is_superadmin = true;
        $admin->save();

        $response = $this->postJson('/api/superadmin/auth/login', [
            'email' => 'admin@test.com',
            'password' => 'secret123'
        ]);

        $response->assertStatus(200)
            ->assertJsonStructure([
                'user' => ['id', 'name', 'email', 'role', 'is_superadmin'],
                'token'
            ]);
    }

    public function test_normal_user_cannot_login_as_superadmin(): void
    {
        // Create a normal user
        User::create([
            'name' => 'Normal User',
            'email' => 'user@test.com',
            'password' => Hash::make('secret123'),
            'is_superadmin' => false,
        ]);

        $response = $this->postJson('/api/superadmin/auth/login', [
            'email' => 'user@test.com',
            'password' => 'secret123'
        ]);

        $response->assertStatus(401);
    }

    public function test_unauthorized_users_blocked_from_superadmin_endpoints(): void
    {
        // 1. Completely unauthenticated guest
        $response = $this->getJson('/api/superadmin/stats');
        $response->assertStatus(401);

        // 2. Authenticated as standard clinic staff (non-superadmin)
        $tenant = Tenant::create(['tenant_name' => 'Demo Tenant', 'subdomain' => 'demo']);
        $clinic = Clinic::create([
            'tenant_id' => $tenant->id,
            'clinic_name' => 'Demo Clinic',
            'owner_name' => 'Owner',
            'email' => 'owner@clinic.com',
            'contact_number' => '123',
            'address' => '123'
        ]);
        $staff = ClinicStaff::create([
            'clinic_id' => $clinic->id,
            'name' => 'Staff Doctor',
            'email' => 'doctor@clinic.com',
            'password' => Hash::make('password'),
            'role' => 'doctor'
        ]);

        Sanctum::actingAs($staff);

        $response = $this->getJson('/api/superadmin/stats');
        // Middleware should block this
        $response->assertStatus(403)
            ->assertJson([
                'message' => 'Unauthorized. Superadmin access required.'
            ]);
    }

    public function test_authenticated_superadmin_can_access_endpoints(): void
    {
        $admin = User::create([
            'name' => 'Admin User',
            'email' => 'admin@test.com',
            'password' => Hash::make('secret123'),
        ]);
        $admin->is_superadmin = true;
        $admin->save();

        Sanctum::actingAs($admin);

        $response = $this->getJson('/api/superadmin/stats');
        $response->assertStatus(200)
            ->assertJsonStructure([
                'stats' => ['totalClinics', 'totalPatients', 'totalAppointments', 'activeTrials', 'activePlans', 'estimatedMrr'],
                'planBreakdown'
            ]);
    }

    public function test_suspending_clinic_revokes_staff_tokens_and_blocks_login(): void
    {
        $admin = User::create([
            'name' => 'Lead Admin',
            'email' => 'lead.super@pivodent.io',
            'password' => Hash::make('secret123'),
        ]);
        $admin->is_superadmin = true;
        $admin->save();

        $tenant = Tenant::create(['tenant_name' => 'Smile Tenant', 'subdomain' => 'smile-test', 'status' => 'active']);
        $clinic = Clinic::create([
            'tenant_id' => $tenant->id,
            'clinic_name' => 'Smile Dental',
            'owner_name' => 'Dr. Smile',
            'email' => 'owner@smile.com',
            'contact_number' => '09171234567',
            'address' => 'Makati',
            'status' => 'active',
        ]);
        $staff = ClinicStaff::create([
            'clinic_id' => $clinic->id,
            'name' => 'Dr. Smile',
            'email' => 'owner@smile.com',
            'password' => Hash::make('password123'),
            'role' => 'owner',
            'is_active' => true,
            'email_verified_at' => now(),
        ]);

        // Staff issues a token while active
        $staff->createToken('dashboard-access');
        $this->assertEquals(1, $staff->tokens()->count());

        // Superadmin suspends the clinic
        Sanctum::actingAs($admin);
        $suspendRes = $this->postJson("/api/superadmin/clinics/{$clinic->id}/status", [
            'status' => 'suspended',
        ]);
        $suspendRes->assertStatus(200)->assertJson(['success' => true]);

        // Staff tokens should be revoked immediately
        $this->assertEquals(0, $staff->fresh()->tokens()->count());

        // Suspended clinic staff cannot log in
        $loginRes = $this->postJson('/api/dashboard/auth/login', [
            'email' => 'owner@smile.com',
            'password' => 'password123',
        ]);
        $loginRes->assertStatus(403)
            ->assertJson(['clinic_status' => 'suspended']);

        // Audit log records the actual superadmin's email
        $logsRes = $this->getJson('/api/superadmin/activity-logs');
        $logsRes->assertStatus(200)
            ->assertJsonFragment(['admin' => 'lead.super@pivodent.io', 'action' => 'SUSPENDED']);
    }

    public function test_superadmin_can_manage_clinic_subscription_and_extend_trial(): void
    {
        $admin = User::create([
            'name' => 'Ops Admin',
            'email' => 'ops@pivodent.io',
            'password' => Hash::make('secret123'),
        ]);
        $admin->is_superadmin = true;
        $admin->save();

        $proPlan = SubscriptionPlan::create([
            'plan_name' => 'Professional',
            'plan_code' => 'PRO',
            'monthly_price' => 1999,
            'appointment_limit' => null,
            'staff_limit' => 10,
            'branch_limit' => 1,
            'features' => ['basic_booking', 'messenger_bot'],
            'is_active' => true,
        ]);

        $tenant = Tenant::create(['tenant_name' => 'Bright Tenant', 'subdomain' => 'bright-test', 'status' => 'active']);
        $clinic = Clinic::create([
            'tenant_id' => $tenant->id,
            'clinic_name' => 'Bright Dental',
            'owner_name' => 'Dr. Bright',
            'email' => 'bright@clinic.com',
            'contact_number' => '09170000000',
            'address' => 'Taguig',
            'status' => 'trial',
        ]);

        Sanctum::actingAs($admin);

        $res = $this->postJson("/api/superadmin/clinics/{$clinic->id}/subscription", [
            'subscription_plan_id' => $proPlan->id,
            'extend_trial_days' => 14,
            'status' => 'trial',
        ]);

        $res->assertStatus(200)->assertJson(['success' => true]);

        $clinicsRes = $this->getJson('/api/superadmin/clinics');
        $clinicsRes->assertStatus(200)
            ->assertJsonFragment([
                'clinic_name' => 'Bright Dental',
                'plan_code' => 'PRO',
                'staff_count' => 0,
                'patients_count' => 0,
                'fb_connected' => false,
            ]);
    }

    public function test_approving_pending_application_activates_clinic_and_owner_account(): void
    {
        $admin = User::create([
            'name' => 'Review Admin',
            'email' => 'review@pivodent.io',
            'password' => Hash::make('secret123'),
        ]);
        $admin->is_superadmin = true;
        $admin->save();

        $tenant = Tenant::create(['tenant_name' => 'Pending Tenant', 'subdomain' => 'pending-test', 'status' => 'active']);
        $clinic = Clinic::create([
            'tenant_id' => $tenant->id,
            'clinic_name' => 'New Hope Dental',
            'owner_name' => 'Dr. Hope',
            'email' => 'hope@clinic.com',
            'contact_number' => '09179998888',
            'address' => 'QC',
            'status' => 'pending',
        ]);
        $owner = ClinicStaff::create([
            'clinic_id' => $clinic->id,
            'name' => 'Dr. Hope',
            'email' => 'hope@clinic.com',
            'password' => Hash::make('password123'),
            'role' => 'owner',
            'is_active' => false,
            'email_verified_at' => null,
        ]);

        // Blocked while pending
        $this->postJson('/api/dashboard/auth/login', [
            'email' => 'hope@clinic.com',
            'password' => 'password123',
        ])->assertStatus(403);

        // Superadmin approves
        Sanctum::actingAs($admin);
        $this->postJson("/api/superadmin/applications/{$clinic->id}/approve")
            ->assertStatus(200)
            ->assertJson(['success' => true]);

        $owner->refresh();
        $this->assertTrue($owner->is_active);
        $this->assertNotNull($owner->email_verified_at);
        $this->assertEquals('active', $clinic->fresh()->status);

        // Owner can now log in
        $this->postJson('/api/dashboard/auth/login', [
            'email' => 'hope@clinic.com',
            'password' => 'password123',
        ])->assertStatus(200)
            ->assertJsonStructure(['token', 'user', 'clinic']);
    }

    public function test_expire_clinic_trials_command_expires_overdue_trials_and_revokes_tokens(): void
    {
        $admin = User::create([
            'name' => 'Sweep Admin',
            'email' => 'sweep@pivodent.io',
            'password' => Hash::make('secret123'),
        ]);
        $admin->is_superadmin = true;
        $admin->save();

        $plan = SubscriptionPlan::create([
            'plan_name' => 'Free Trial',
            'plan_code' => 'FREE',
            'monthly_price' => 0,
            'features' => ['basic_booking'],
            'is_active' => true,
        ]);

        // Clinic with expired trial (ended yesterday)
        $tenant1 = Tenant::create(['tenant_name' => 'Expired Tenant', 'subdomain' => 'expired-trial', 'status' => 'active']);
        $expiredClinic = Clinic::create([
            'tenant_id' => $tenant1->id,
            'clinic_name' => 'Expired Trial Clinic',
            'owner_name' => 'Dr. Late',
            'email' => 'late@clinic.com',
            'contact_number' => '09171112222',
            'address' => 'Cebu',
            'status' => 'trial',
        ]);
        Subscription::create([
            'clinic_id' => $expiredClinic->id,
            'subscription_plan_id' => $plan->id,
            'status' => 'trial',
            'start_date' => now()->subDays(15)->toDateString(),
            'end_date' => now()->subDay()->toDateString(),
            'trial_ends_at' => now()->subDay()->toDateString(),
        ]);
        $staff = ClinicStaff::create([
            'clinic_id' => $expiredClinic->id,
            'name' => 'Dr. Late',
            'email' => 'late@clinic.com',
            'password' => Hash::make('password123'),
            'role' => 'owner',
            'is_active' => true,
            'email_verified_at' => now(),
        ]);
        $staff->createToken('dashboard-access');

        // Clinic with active future trial
        $tenant2 = Tenant::create(['tenant_name' => 'Fresh Tenant', 'subdomain' => 'fresh-trial', 'status' => 'active']);
        $freshClinic = Clinic::create([
            'tenant_id' => $tenant2->id,
            'clinic_name' => 'Fresh Trial Clinic',
            'owner_name' => 'Dr. Fresh',
            'email' => 'fresh@clinic.com',
            'contact_number' => '09173334444',
            'address' => 'Davao',
            'status' => 'trial',
        ]);
        Subscription::create([
            'clinic_id' => $freshClinic->id,
            'subscription_plan_id' => $plan->id,
            'status' => 'trial',
            'start_date' => now()->toDateString(),
            'end_date' => now()->addDays(14)->toDateString(),
            'trial_ends_at' => now()->addDays(14)->toDateString(),
        ]);

        Sanctum::actingAs($admin);
        $this->postJson('/api/superadmin/clinics/expire-trials')
            ->assertStatus(200)
            ->assertJson(['success' => true]);

        $this->assertEquals('expired', $expiredClinic->fresh()->status);
        $this->assertEquals(0, $staff->fresh()->tokens()->count());
        $this->assertEquals('trial', $freshClinic->fresh()->status);
    }

    public function test_superadmin_owner_support_verify_and_password_reset(): void
    {
        $admin = User::create([
            'name' => 'Support Admin',
            'email' => 'support@pivodent.io',
            'password' => Hash::make('secret123'),
        ]);
        $admin->is_superadmin = true;
        $admin->save();

        $tenant = Tenant::create(['tenant_name' => 'Help Tenant', 'subdomain' => 'help-clinic', 'status' => 'active']);
        $clinic = Clinic::create([
            'tenant_id' => $tenant->id,
            'clinic_name' => 'Help Clinic',
            'owner_name' => 'Dr. Help',
            'email' => 'help@clinic.com',
            'contact_number' => '09175556666',
            'address' => 'Pasig',
            'status' => 'active',
        ]);
        $owner = ClinicStaff::create([
            'clinic_id' => $clinic->id,
            'name' => 'Dr. Help',
            'email' => 'help@clinic.com',
            'password' => Hash::make('password123'),
            'role' => 'owner',
            'is_active' => false,
            'email_verified_at' => null,
        ]);

        Sanctum::actingAs($admin);

        // Verify owner
        $this->postJson("/api/superadmin/clinics/{$clinic->id}/owner/verify")
            ->assertStatus(200)
            ->assertJson(['success' => true]);

        $owner->refresh();
        $this->assertTrue($owner->is_active);
        $this->assertNotNull($owner->email_verified_at);

        // Issue password reset
        $this->postJson("/api/superadmin/clinics/{$clinic->id}/owner/reset-password")
            ->assertStatus(200)
            ->assertJson(['success' => true]);

        $this->assertDatabaseHas('password_reset_tokens', ['email' => 'help@clinic.com']);
    }

    public function test_superadmin_team_and_password_management(): void
    {
        $admin = User::create([
            'name' => 'Primary Admin',
            'email' => 'primary@pivodent.io',
            'password' => Hash::make('oldpass123'),
        ]);
        $admin->is_superadmin = true;
        $admin->save();

        Sanctum::actingAs($admin);

        // Wrong current password rejected
        $this->putJson('/api/superadmin/auth/password', [
            'current_password' => 'wrongpass',
            'password' => 'newpass1234',
            'password_confirmation' => 'newpass1234',
        ])->assertStatus(422);

        // Valid password change
        $this->putJson('/api/superadmin/auth/password', [
            'current_password' => 'oldpass123',
            'password' => 'newpass1234',
            'password_confirmation' => 'newpass1234',
        ])->assertStatus(200)->assertJson(['success' => true]);

        $this->assertTrue(Hash::check('newpass1234', $admin->fresh()->password));

        // Create second superadmin
        $createRes = $this->postJson('/api/superadmin/admins', [
            'name' => 'Second Admin',
            'email' => 'second@pivodent.io',
            'password' => 'tempPass123',
        ]);
        $createRes->assertStatus(201)->assertJson(['success' => true]);
        $secondId = $createRes->json('admin.id');

        // Cannot remove self
        $this->deleteJson("/api/superadmin/admins/{$admin->id}")
            ->assertStatus(400);

        // Can remove second superadmin
        $this->deleteJson("/api/superadmin/admins/{$secondId}")
            ->assertStatus(200)
            ->assertJson(['success' => true]);
    }

    public function test_public_booking_endpoints_blocked_when_clinic_suspended(): void
    {
        $tenant = Tenant::create(['tenant_name' => 'Blocked Public', 'subdomain' => 'blocked-clinic', 'status' => 'active']);
        $clinic = Clinic::create([
            'tenant_id' => $tenant->id,
            'clinic_name' => 'Blocked Clinic',
            'owner_name' => 'Dr. Blocked',
            'email' => 'blocked@clinic.com',
            'contact_number' => '09171239999',
            'address' => 'Manila',
            'status' => 'suspended',
        ]);

        $this->getJson('/api/public/clinics/blocked-clinic/info')
            ->assertStatus(403)
            ->assertJson(['clinic_status' => 'suspended']);

        $this->getJson('/api/public/clinics/blocked-clinic/services')
            ->assertStatus(403)
            ->assertJson(['clinic_status' => 'suspended']);

        // Reactivate clinic -> public info works
        $clinic->update(['status' => 'active']);
        $this->getJson('/api/public/clinics/blocked-clinic/info')
            ->assertStatus(200)
            ->assertJsonFragment(['clinic_name' => 'Blocked Clinic']);
    }

    public function test_activity_logs_pagination_filtering_and_csv_export(): void
    {
        $admin = User::create([
            'name' => 'Audit Admin',
            'email' => 'audit@pivodent.io',
            'password' => Hash::make('secret123'),
        ]);
        $admin->is_superadmin = true;
        $admin->save();

        AuditLog::create([
            'user_id' => $admin->id,
            'user_type' => 'superadmin',
            'action' => 'SUSPENDED',
            'details' => ['message' => 'Suspended Alpha Clinic', 'admin_email' => 'audit@pivodent.io'],
        ]);
        AuditLog::create([
            'user_id' => $admin->id,
            'user_type' => 'superadmin',
            'action' => 'PLAN_CREATED',
            'details' => ['message' => 'Created Growth Plan', 'admin_email' => 'audit@pivodent.io'],
        ]);

        Sanctum::actingAs($admin);

        // Filtered query
        $filtered = $this->getJson('/api/superadmin/activity-logs?action=SUSPENDED&per_page=10');
        $filtered->assertStatus(200)
            ->assertJsonPath('meta.total', 1)
            ->assertJsonFragment(['action' => 'SUSPENDED', 'admin' => 'audit@pivodent.io']);

        // CSV Export
        $csvRes = $this->get('/api/superadmin/activity-logs/export?action=SUSPENDED');
        $csvRes->assertStatus(200);
        $this->assertStringContainsString('text/csv', (string) $csvRes->headers->get('Content-Type'));
        $this->assertStringContainsString('Suspended Alpha Clinic', $csvRes->streamedContent());
    }

    public function test_platform_announcements_lifecycle_and_clinic_visibility(): void
    {
        $admin = User::create([
            'name' => 'Broadcast Admin',
            'email' => 'broadcast@pivodent.io',
            'password' => Hash::make('secret123'),
        ]);
        $admin->is_superadmin = true;
        $admin->save();

        $tenant = Tenant::create(['tenant_name' => 'Viewer Tenant', 'subdomain' => 'viewer-clinic', 'status' => 'active']);
        $clinic = Clinic::create([
            'tenant_id' => $tenant->id,
            'clinic_name' => 'Viewer Clinic',
            'owner_name' => 'Dr. Viewer',
            'email' => 'viewer@clinic.com',
            'contact_number' => '09178889999',
            'address' => 'QC',
            'status' => 'active',
        ]);
        $staff = ClinicStaff::create([
            'clinic_id' => $clinic->id,
            'name' => 'Dr. Viewer',
            'email' => 'viewer@clinic.com',
            'password' => Hash::make('password123'),
            'role' => 'owner',
            'is_active' => true,
            'email_verified_at' => now(),
        ]);

        // Superadmin publishes a maintenance banner
        Sanctum::actingAs($admin);
        $createRes = $this->postJson('/api/superadmin/announcements', [
            'title' => 'Scheduled Maintenance',
            'message' => 'System upgrade tonight at 11 PM.',
            'type' => 'maintenance',
        ]);
        $createRes->assertStatus(201)->assertJson(['success' => true]);
        $annId = $createRes->json('announcement.id');

        // Clinic staff sees the active banner
        Sanctum::actingAs($staff);
        $this->getJson('/api/dashboard/announcements')
            ->assertStatus(200)
            ->assertJsonCount(1)
            ->assertJsonFragment(['title' => 'Scheduled Maintenance', 'type' => 'maintenance']);

        // Superadmin pauses the banner -> clinic no longer sees it
        Sanctum::actingAs($admin);
        $this->postJson("/api/superadmin/announcements/{$annId}/toggle")
            ->assertStatus(200)
            ->assertJson(['is_active' => false]);

        Sanctum::actingAs($staff);
        $this->getJson('/api/dashboard/announcements')
            ->assertStatus(200)
            ->assertJsonCount(0);
    }
}
