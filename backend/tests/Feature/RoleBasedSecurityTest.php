<?php

namespace Tests\Feature;

use App\Models\{Appointment, Clinic, ClinicStaff, DentalService, Patient, SubscriptionPlan, Tenant, User};
use Database\Seeders\DentalSystemSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class RoleBasedSecurityTest extends TestCase
{
    use RefreshDatabase;

    protected Clinic $clinic;
    protected Clinic $otherClinic;
    protected ClinicStaff $owner;
    protected ClinicStaff $admin;
    protected ClinicStaff $restrictedAdmin;
    protected ClinicStaff $dentist;
    protected ClinicStaff $assistant;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(DentalSystemSeeder::class);

        $this->clinic = Clinic::first();
        $this->owner = ClinicStaff::where('clinic_id', $this->clinic->id)->where('role', 'owner')->first()
            ?? ClinicStaff::create([
                'clinic_id' => $this->clinic->id,
                'name' => 'Clinic Owner',
                'email' => 'owner.sec@happysmiles.com',
                'password' => bcrypt('password'),
                'role' => 'owner',
                'is_active' => true,
                'email_verified_at' => now(),
            ]);

        $this->admin = ClinicStaff::create([
            'clinic_id' => $this->clinic->id,
            'name' => 'Clinic Admin',
            'email' => 'admin.sec@happysmiles.com',
            'password' => bcrypt('password'),
            'role' => 'admin',
            'permissions' => ['role_title' => 'Admin'],
            'is_active' => true,
            'email_verified_at' => now(),
        ]);

        $this->restrictedAdmin = ClinicStaff::create([
            'clinic_id' => $this->clinic->id,
            'name' => 'Restricted Admin',
            'email' => 'restricted.sec@happysmiles.com',
            'password' => bcrypt('password'),
            'role' => 'admin',
            'permissions' => ['role_title' => 'Admin (restricted)'],
            'is_active' => true,
            'email_verified_at' => now(),
        ]);

        $this->dentist = ClinicStaff::create([
            'clinic_id' => $this->clinic->id,
            'name' => 'Dr. Dentist',
            'email' => 'dentist.sec@happysmiles.com',
            'password' => bcrypt('password'),
            'role' => 'doctor',
            'permissions' => ['role_title' => 'Dentist'],
            'is_active' => true,
            'email_verified_at' => now(),
        ]);

        $this->assistant = ClinicStaff::create([
            'clinic_id' => $this->clinic->id,
            'name' => 'Dental Assistant',
            'email' => 'assistant.sec@happysmiles.com',
            'password' => bcrypt('password'),
            'role' => 'staff',
            'permissions' => ['role_title' => 'Dental Assistant'],
            'is_active' => true,
            'email_verified_at' => now(),
        ]);

        $otherTenant = Tenant::create(['tenant_name' => 'Other Clinic', 'subdomain' => 'other-clinic-sec']);
        $this->otherClinic = Clinic::create([
            'tenant_id' => $otherTenant->id,
            'clinic_name' => 'Other Clinic',
            'owner_name' => 'Other Owner',
            'email' => 'other@clinic.com',
            'contact_number' => '09179998888',
            'address' => 'Other Address',
            'status' => 'active',
        ]);
    }

    public function test_assistant_and_dentist_cannot_escalate_privileges_via_update_staff(): void
    {
        foreach ([$this->assistant, $this->dentist] as $staff) {
            Sanctum::actingAs($staff);

            $res = $this->putJson("/api/dashboard/staff/{$staff->id}", [
                'name' => $staff->name,
                'email' => $staff->email,
                'role' => 'Clinic Owner',
            ]);
            $res->assertStatus(403);

            $staff->refresh();
            $this->assertNotEquals('owner', $staff->role);
        }
    }

    public function test_assistant_and_dentist_cannot_view_staff_or_manage_settings_services_integrations_or_subscription(): void
    {
        foreach ([$this->assistant, $this->dentist] as $staff) {
            Sanctum::actingAs($staff);

            $this->getJson('/api/dashboard/staff')->assertStatus(403);
            $this->getJson('/api/dashboard/settings')->assertStatus(403);
            $this->postJson('/api/dashboard/settings', [
                'clinic_name' => 'Hacked',
                'contact_number' => '123',
                'address' => 'Hacked',
            ])->assertStatus(403);
            $this->postJson('/api/dashboard/services', [
                'service_name' => 'Unauthorized Service',
                'price' => 100,
            ])->assertStatus(403);
            $this->getJson('/api/dashboard/facebook/auth-url')->assertStatus(403);
            $this->getJson('/api/dashboard/inbox')->assertStatus(403);
            $this->postJson('/api/dashboard/inbox/reply', [
                'conversation_id' => 'patient_1',
                'message' => 'Unauthorized',
            ])->assertStatus(403);
            $this->postJson('/api/dashboard/inbox/status', [
                'conversation_id' => 'patient_1',
                'resolved' => true,
            ])->assertStatus(403);
            $this->getJson('/api/dashboard/subscription')->assertStatus(403);
            $this->postJson('/api/dashboard/subscription/change-plan', [
                'plan_code' => 'PRO',
            ])->assertStatus(403);
            $this->getJson('/api/dashboard/analytics')->assertStatus(403);
        }
    }

    public function test_messenger_inbox_allowed_only_for_owner_and_admin_and_subscription_only_for_owner(): void
    {
        // Owner can access both inbox and subscription
        Sanctum::actingAs($this->owner);
        $this->getJson('/api/dashboard/inbox')->assertStatus(200);
        $this->getJson('/api/dashboard/subscription')->assertStatus(200);

        // Admin can access inbox, but NOT subscription
        Sanctum::actingAs($this->admin);
        $this->getJson('/api/dashboard/inbox')->assertStatus(200);
        $this->getJson('/api/dashboard/subscription')->assertStatus(403);
        $this->postJson('/api/dashboard/subscription/change-plan', [
            'plan_code' => 'PRO',
        ])->assertStatus(403);

        // Restricted admin can access inbox, but NOT subscription
        Sanctum::actingAs($this->restrictedAdmin);
        $this->getJson('/api/dashboard/inbox')->assertStatus(200);
        $this->getJson('/api/dashboard/subscription')->assertStatus(403);
    }

    public function test_only_dentist_can_write_patient_clinical_notes(): void
    {
        $patient = Patient::create([
            'clinic_id' => $this->clinic->id,
            'full_name' => 'Clinical Note Patient',
            'contact_number' => '09173334444',
        ]);

        $payload = [
            'subjective' => 'Mild tooth sensitivity on cold drinks.',
            'assessment' => 'Enamel erosion',
            'plan' => 'Fluoride varnish application',
        ];

        $rxPayload = [
            'prescription_date' => now()->toDateString(),
            'doctor_name' => 'Dr. Dentist',
            'items' => [
                ['name' => 'Amoxicillin', 'dosage' => '500mg', 'frequency' => '3x a day', 'quantity' => '21'],
            ],
        ];

        // Non-dentists (owner, admin, restricted admin, dental assistant) cannot write clinical notes or prescriptions
        foreach ([$this->owner, $this->admin, $this->restrictedAdmin, $this->assistant] as $nonDentist) {
            Sanctum::actingAs($nonDentist);
            $this->postJson("/api/dashboard/patients/{$patient->id}/soap-notes", $payload)
                ->assertStatus(403);
            $this->postJson("/api/dashboard/patients/{$patient->id}/prescriptions", $rxPayload)
                ->assertStatus(403);
        }

        // Dentist CAN write clinical notes and prescriptions
        Sanctum::actingAs($this->dentist);
        $this->postJson("/api/dashboard/patients/{$patient->id}/soap-notes", $payload)
            ->assertStatus(201)
            ->assertJson(['success' => true]);
        $this->postJson("/api/dashboard/patients/{$patient->id}/prescriptions", $rxPayload)
            ->assertStatus(200);
    }

    public function test_dentist_overview_redacts_revenue_metrics(): void
    {
        Sanctum::actingAs($this->dentist);

        $res = $this->getJson('/api/dashboard/overview');
        $res->assertStatus(200);
        $this->assertNull($res->json('stats.revenueThisMonth'));
        $this->assertNull($res->json('stats.revenueLastMonth'));
        $this->assertNull($res->json('stats.revenueGrowth'));
    }

    public function test_admin_cannot_create_or_promote_owner_or_modify_owner(): void
    {
        Sanctum::actingAs($this->admin);

        // Cannot create an owner with "Clinic Owner"
        $this->postJson('/api/dashboard/staff', [
            'name' => 'Rogue Owner',
            'email' => 'rogue.owner@happysmiles.com',
            'role' => 'Clinic Owner',
        ])->assertStatus(403);

        // Cannot create an owner with "Owner/Administrator"
        $this->postJson('/api/dashboard/staff', [
            'name' => 'Rogue Owner 2',
            'email' => 'rogue2.owner@happysmiles.com',
            'role' => 'Owner/Administrator',
        ])->assertStatus(403);

        // Cannot promote assistant to owner
        $this->putJson("/api/dashboard/staff/{$this->assistant->id}", [
            'name' => $this->assistant->name,
            'email' => $this->assistant->email,
            'role' => 'owner',
        ])->assertStatus(403);

        // Cannot promote assistant to Owner/Administrator
        $this->putJson("/api/dashboard/staff/{$this->assistant->id}", [
            'name' => $this->assistant->name,
            'email' => $this->assistant->email,
            'role' => 'Owner/Administrator',
        ])->assertStatus(403);

        // Cannot modify or deactivate existing owner
        $this->putJson("/api/dashboard/staff/{$this->owner->id}", [
            'name' => 'Tampered Owner',
            'email' => $this->owner->email,
            'role' => 'staff',
            'is_active' => false,
        ])->assertStatus(403);

        // Cannot delete existing owner
        $this->deleteJson("/api/dashboard/staff/{$this->owner->id}")->assertStatus(403);
    }

    public function test_restricted_admin_cannot_manage_staff_settings_or_prescriptions(): void
    {
        $patient = Patient::create([
            'clinic_id' => $this->clinic->id,
            'full_name' => 'Restricted Test Patient',
            'contact_number' => '09171112222',
        ]);

        Sanctum::actingAs($this->restrictedAdmin);

        $this->getJson('/api/dashboard/staff')->assertStatus(403);
        $this->getJson('/api/dashboard/settings')->assertStatus(403);
        $this->postJson("/api/dashboard/patients/{$patient->id}/prescriptions", [
            'prescription_date' => now()->toDateString(),
            'doctor_name' => 'Dr. Fake',
            'items' => [['name' => 'Med', 'dosage' => '10mg', 'frequency' => '1x', 'quantity' => '1']],
        ])->assertStatus(403);
        $this->postJson("/api/dashboard/patients/{$patient->id}/soap-notes", [
            'subjective' => 'Pain',
            'assessment' => 'Caries',
            'plan' => 'Filling',
        ])->assertStatus(403);

        // Restricted admin CAN still view analytics
        $this->getJson('/api/dashboard/analytics')->assertStatus(200);
    }

    public function test_owner_cannot_reference_other_clinic_dental_service(): void
    {
        $otherService = DentalService::create([
            'clinic_id' => $this->otherClinic->id,
            'service_name' => 'Other Clinic Service',
            'price' => 999,
            'duration_minutes' => 30,
            'is_active' => true,
        ]);

        Sanctum::actingAs($this->owner);

        $this->postJson('/api/dashboard/appointments', [
            'patient_name' => 'Test Patient',
            'phone' => '09171234567',
            'service_id' => $otherService->id,
            'date' => now()->addDay()->toDateString(),
            'time' => '10:00',
        ])->assertStatus(422);
    }

    public function test_superadmin_cannot_be_accessed_by_clinic_owner(): void
    {
        Sanctum::actingAs($this->owner);
        $this->getJson('/api/superadmin/stats')->assertStatus(403);
        $this->getJson('/api/superadmin/clinics')->assertStatus(403);
    }

    public function test_public_endpoints_do_not_fallback_to_first_clinic_or_expose_mock_patients(): void
    {
        $this->getJson('/api/public/clinics/non-existent-clinic-xyz/info')->assertStatus(404);
        $this->get('/book/non-existent-clinic-xyz')->assertStatus(404);

        $res = $this->getJson("/api/public/clinics/{$this->clinic->slug}/appointments/lookup?query=p-001");
        $res->assertStatus(200);
        $this->assertArrayNotHasKey('patient_found', $res->json());
    }
}
