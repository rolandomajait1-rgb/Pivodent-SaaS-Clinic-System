<?php

namespace Tests\Feature;

use App\Models\{Clinic, ClinicStaff};
use Database\Seeders\DentalSystemSeeder;
use Tests\TestCase;
use Laravel\Sanctum\Sanctum;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;

class StaffInvitationAndRoleVerificationTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(DentalSystemSeeder::class);
    }

    public function test_owner_can_invite_dentist_and_generate_token(): void
    {
        $owner = ClinicStaff::where('email', 'doctor@happysmiles.com')->first();
        Sanctum::actingAs($owner);

        $payload = [
            'name'  => 'Dr. Samantha Cruz',
            'email' => 'dr.cruz@happysmiles.com',
            'role'  => 'Dentist',
        ];

        $response = $this->postJson('/api/dashboard/staff', $payload);

        $response->assertStatus(201)
            ->assertJson([
                'success' => true,
                'staff' => [
                    'name'           => 'Dr. Samantha Cruz',
                    'email'          => 'dr.cruz@happysmiles.com',
                    'role'           => 'Dentist',
                    'invite_pending' => true,
                ]
            ]);

        $created = ClinicStaff::where('email', 'dr.cruz@happysmiles.com')->first();
        $this->assertNotNull($created);
        $this->assertEquals('doctor', $created->role);
        $this->assertNotEmpty($created->invite_token);
        $this->assertEquals(64, strlen($created->invite_token)); // Stored as SHA-256 hash
        $this->assertNotNull($created->invite_expires_at);
        $this->assertNull($created->email_verified_at);
        $this->assertTrue($created->isInvitationPending());

        // Ensure GET /api/dashboard/staff does NOT expose invite_url or invite_token
        $listRes = $this->getJson('/api/dashboard/staff');
        $listRes->assertStatus(200);
        $invitedEntry = collect($listRes->json('staff'))->firstWhere('email', 'dr.cruz@happysmiles.com');
        $this->assertNotNull($invitedEntry);
        $this->assertArrayNotHasKey('invite_url', $invitedEntry);
        $this->assertArrayNotHasKey('invite_token', $invitedEntry);
    }

    public function test_invited_dentist_can_accept_invitation_and_activate(): void
    {
        $clinic = Clinic::first();
        $token = 'test_dentist_invite_token_1234567890';
        $staff = ClinicStaff::create([
            'clinic_id'         => $clinic->id,
            'name'              => 'Dr. Kevin Tan',
            'email'             => 'kevin.tan@pivodent.com',
            'password'          => Hash::make(Str::random(16)),
            'role'              => 'doctor',
            'permissions'       => ['role_title' => 'Dentist'],
            'is_active'         => true,
            'invite_token'      => hash('sha256', $token),
            'invite_expires_at' => now()->addHours(48),
            'email_verified_at' => null,
        ]);

        $payload = [
            'token'                 => $token,
            'password'              => 'DentistSecurePass123!',
            'password_confirmation' => 'DentistSecurePass123!',
        ];

        $response = $this->postJson('/api/dashboard/auth/accept-invite', $payload);

        $response->assertStatus(200)
            ->assertJson([
                'success' => true,
                'user' => [
                    'name'         => 'Dr. Kevin Tan',
                    'email'        => 'kevin.tan@pivodent.com',
                    'role'         => 'doctor',
                    'role_display' => 'Dentist',
                ]
            ]);

        $responseData = $response->json();
        $this->assertNotEmpty($responseData['token']);

        // Verify database state: token cleared, email_verified_at set
        $staff->refresh();
        $this->assertNull($staff->invite_token);
        $this->assertNull($staff->invite_expires_at);
        $this->assertNotNull($staff->email_verified_at);
        $this->assertTrue($staff->is_active);

        // Verify newly activated dentist can access dashboard overview using Sanctum token
        $overviewResponse = $this->withHeader('Authorization', 'Bearer ' . $responseData['token'])
            ->getJson('/api/dashboard/overview');

        $overviewResponse->assertStatus(200)
            ->assertJsonStructure(['stats', 'todayAppointments', 'alerts']);
    }

    public function test_expired_invite_token_is_rejected(): void
    {
        $clinic = Clinic::first();
        $token = 'expired_invite_token_xyz';
        ClinicStaff::create([
            'clinic_id'         => $clinic->id,
            'name'              => 'Dr. Expired',
            'email'             => 'expired@pivodent.com',
            'password'          => Hash::make(Str::random(16)),
            'role'              => 'doctor',
            'permissions'       => ['role_title' => 'Dentist'],
            'is_active'         => true,
            'invite_token'      => hash('sha256', $token),
            'invite_expires_at' => now()->subHour(), // Expired 1 hour ago
            'email_verified_at' => null,
        ]);

        $payload = [
            'token'                 => $token,
            'password'              => 'SecretPassword123!',
            'password_confirmation' => 'SecretPassword123!',
        ];

        $response = $this->postJson('/api/dashboard/auth/accept-invite', $payload);

        $response->assertStatus(410)
            ->assertJson([
                'success' => false,
            ]);
    }

    public function test_invalid_invite_token_returns_404(): void
    {
        $payload = [
            'token'                 => 'non_existent_token_999',
            'password'              => 'SecretPassword123!',
            'password_confirmation' => 'SecretPassword123!',
        ];

        $response = $this->postJson('/api/dashboard/auth/accept-invite', $payload);

        $response->assertStatus(404)
            ->assertJson([
                'success' => false,
            ]);
    }

    public function test_invited_assistant_can_accept_and_has_assistant_role(): void
    {
        $clinic = Clinic::first();
        $token = 'assistant_invite_token_abc';
        ClinicStaff::create([
            'clinic_id'         => $clinic->id,
            'name'              => 'Nurse Joy',
            'email'             => 'nurse.joy@pivodent.com',
            'password'          => Hash::make(Str::random(16)),
            'role'              => 'staff',
            'permissions'       => ['role_title' => 'Dental Assistant'],
            'is_active'         => true,
            'invite_token'      => hash('sha256', $token),
            'invite_expires_at' => now()->addHours(48),
            'email_verified_at' => null,
        ]);

        $payload = [
            'token'                 => $token,
            'password'              => 'NursePassword123!',
            'password_confirmation' => 'NursePassword123!',
        ];

        $response = $this->postJson('/api/dashboard/auth/accept-invite', $payload);

        $response->assertStatus(200)
            ->assertJson([
                'success' => true,
                'user' => [
                    'name'         => 'Nurse Joy',
                    'email'        => 'nurse.joy@pivodent.com',
                    'role'         => 'staff',
                    'role_display' => 'Dental Assistant',
                ]
            ]);
    }

    public function test_removed_staff_immediately_loses_all_dashboard_access_and_tokens_are_revoked(): void
    {
        $clinic = Clinic::first();
        $owner = ClinicStaff::where('clinic_id', $clinic->id)->where('role', 'owner')->first();

        // 1. Create and log in a dentist staff member
        $dentist = ClinicStaff::create([
            'clinic_id'         => $clinic->id,
            'name'              => 'Dr. Maria Santos',
            'email'             => 'maria.santos@pivodent.com',
            'password'          => Hash::make('SecretPass123!'),
            'role'              => 'doctor',
            'permissions'       => ['role_title' => 'Dentist'],
            'is_active'         => true,
            'email_verified_at' => now(),
        ]);

        $token = $dentist->createToken('dashboard-access')->plainTextToken;

        // Verify Maria has active dashboard access
        $meRes = $this->withHeader('Authorization', 'Bearer ' . $token)
            ->getJson('/api/dashboard/auth/me');
        $meRes->assertStatus(200)
            ->assertJson([
                'user' => [
                    'email' => 'maria.santos@pivodent.com',
                    'role'  => 'doctor',
                ]
            ]);

        // 2. Owner removes Dr. Maria Santos
        Sanctum::actingAs($owner);
        $deleteRes = $this->deleteJson("/api/dashboard/staff/{$dentist->id}");
        $deleteRes->assertStatus(200)
            ->assertJson([
                'success' => true,
            ]);

        // Verify Dr. Maria is deleted from clinic_staff table
        $this->assertNull(ClinicStaff::find($dentist->id));

        // Reset auth guard from owner's actingAs so Sanctum parses the raw Bearer header
        $this->app['auth']->forgetGuards();

        // 3. Attempting any API call with Dr. Maria's token MUST immediately return 401 Unauthorized
        $deniedOverview = $this->withHeader('Authorization', 'Bearer ' . $token)
            ->getJson('/api/dashboard/overview');
        $deniedOverview->assertStatus(401);

        $deniedMe = $this->withHeader('Authorization', 'Bearer ' . $token)
            ->getJson('/api/dashboard/auth/me');
        $deniedMe->assertStatus(401);

        $deniedAppointments = $this->withHeader('Authorization', 'Bearer ' . $token)
            ->getJson('/api/dashboard/appointments');
        $deniedAppointments->assertStatus(401);
    }

    public function test_deactivated_staff_immediately_blocked(): void
    {
        $clinic = Clinic::first();
        $owner = ClinicStaff::where('clinic_id', $clinic->id)->where('role', 'owner')->first();

        // Create active staff member
        $staff = ClinicStaff::create([
            'clinic_id'         => $clinic->id,
            'name'              => 'Inactive Staff Test',
            'email'             => 'inactive@pivodent.com',
            'password'          => Hash::make('SecretPass123!'),
            'role'              => 'staff',
            'permissions'       => ['role_title' => 'Staff'],
            'is_active'         => true,
            'email_verified_at' => now(),
        ]);

        $token = $staff->createToken('dashboard-access')->plainTextToken;

        // Owner deactivates staff member
        Sanctum::actingAs($owner);
        $updateRes = $this->putJson("/api/dashboard/staff/{$staff->id}", [
            'name'      => $staff->name,
            'email'     => $staff->email,
            'role'      => 'Staff',
            'is_active' => false,
        ]);
        $updateRes->assertStatus(200);

        // Reset auth guard from owner's actingAs
        $this->app['auth']->forgetGuards();

        // Access with previous token must fail immediately
        $deniedRes = $this->withHeader('Authorization', 'Bearer ' . $token)
            ->getJson('/api/dashboard/overview');
        $deniedRes->assertStatus(401);
    }
}
