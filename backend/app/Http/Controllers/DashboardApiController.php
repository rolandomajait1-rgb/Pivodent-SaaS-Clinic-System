<?php

namespace App\Http\Controllers;

use App\Http\Controllers\Clinic\{
    AuthController,
    AppointmentController,
    PatientController,
    PrescriptionController,
    ServiceController,
    SettingController,
    IntegrationController,
    StaffController,
    NotificationController,
    SubscriptionController
};
use Illuminate\Http\Request;

class DashboardApiController extends Controller
{
    // Auth delegations
    public function me(Request $request) { return resolve(AuthController::class)->me($request); }
    public function updateProfile(Request $request) { return resolve(AuthController::class)->updateProfile($request); }
    public function changePassword(Request $request) { return resolve(AuthController::class)->changePassword($request); }
    public function login(Request $request) { return resolve(AuthController::class)->login($request); }
    public function logout(Request $request) { return resolve(AuthController::class)->logout($request); }
    public function register(Request $request) { return resolve(AuthController::class)->register($request); }
    public function verifyEmail(Request $request) { return resolve(AuthController::class)->verifyEmail($request); }
    public function resendVerification(Request $request) { return resolve(AuthController::class)->resendVerification($request); }
    public function googleLogin(Request $request) { return resolve(AuthController::class)->googleLogin($request); }
    public function forgotPassword(Request $request) { return resolve(AuthController::class)->forgotPassword($request); }
    public function resetPassword(Request $request) { return resolve(AuthController::class)->resetPassword($request); }
    public function checkInvite(Request $request) { return resolve(AuthController::class)->checkInvite($request); }
    public function acceptInvite(Request $request) { return resolve(AuthController::class)->acceptInvite($request); }

    // Appointments & Walk-In delegations
    public function getOverview(Request $request) { return resolve(AppointmentController::class)->getOverview($request); }
    public function getAnalytics(Request $request) { return resolve(AppointmentController::class)->getAnalytics($request); }
    public function getAppointments(Request $request) { return resolve(AppointmentController::class)->getAppointments($request); }
    public function createAppointment(Request $request) { return resolve(AppointmentController::class)->createAppointment($request); }
    public function updateAppointmentStatus(Request $request, int $id) { return resolve(AppointmentController::class)->updateAppointmentStatus($request, $id); }

    // Patients & EHR delegations
    public function getPatients(Request $request) { return resolve(PatientController::class)->getPatients($request); }
    public function createPatient(Request $request) { return resolve(PatientController::class)->createPatient($request); }
    public function updatePatient(Request $request, int $id) { return resolve(PatientController::class)->updatePatient($request, $id); }
    public function getPatientEhr(Request $request, int $id) { return resolve(PatientController::class)->getPatientEhr($request, $id); }
    public function createPrescription(Request $request, int $id) { return resolve(PrescriptionController::class)->createPrescription($request, $id); }
    public function storeSoapNote(Request $request, int $id) { return resolve(PatientController::class)->storeSoapNote($request, $id); }

    // Staff & Users delegations
    public function getStaff(Request $request) { return resolve(StaffController::class)->getStaff($request); }
    public function createStaff(Request $request) { return resolve(StaffController::class)->createStaff($request); }
    public function updateStaff(Request $request, int $id) { return resolve(StaffController::class)->updateStaff($request, $id); }
    public function deleteStaff(Request $request, int $id) { return resolve(StaffController::class)->deleteStaff($request, $id); }

    // Dental Services delegations
    public function getServices(Request $request) { return resolve(ServiceController::class)->getServices($request); }
    public function addService(Request $request) { return resolve(ServiceController::class)->addService($request); }
    public function updateService(int $id, Request $request) { return resolve(ServiceController::class)->updateService($request, $id); }
    public function deleteService(int $id, Request $request) { return resolve(ServiceController::class)->deleteService($request, $id); }

    // Settings delegations
    public function getSettings(Request $request) { return resolve(SettingController::class)->getSettings($request); }
    public function updateSettings(Request $request) { return resolve(SettingController::class)->updateSettings($request); }
    public function testEmailWorkflow(Request $request) { return resolve(SettingController::class)->testEmailWorkflow($request); }

    // Integrations delegations (Facebook Messenger)
    public function getFacebookAuthUrl(Request $request) { return resolve(IntegrationController::class)->getFacebookAuthUrl($request); }
    public function handleFacebookCallback(Request $request) { return resolve(IntegrationController::class)->handleFacebookCallback($request); }
    public function connectFacebookPage(Request $request) { return resolve(IntegrationController::class)->connectFacebookPage($request); }
    public function disconnectFacebookPage(Request $request) { return resolve(IntegrationController::class)->disconnectFacebookPage($request); }
    public function getFacebookPageDetails(Request $request) { return resolve(IntegrationController::class)->getFacebookPageDetails($request); }
    public function validateFacebookToken(Request $request) { return resolve(IntegrationController::class)->validateFacebookToken($request); }
    public function testFacebookWebhook(Request $request) { return resolve(IntegrationController::class)->testFacebookWebhook($request); }
    public function getInboxConversations(Request $request) { return resolve(IntegrationController::class)->getInboxConversations($request); }
    public function sendInboxReply(Request $request) { return resolve(IntegrationController::class)->sendInboxReply($request); }
    public function updateInboxConversationStatus(Request $request) { return resolve(IntegrationController::class)->updateInboxConversationStatus($request); }

    // Notifications delegations
    public function getNotifications(Request $request) { return resolve(NotificationController::class)->getNotifications($request); }
    public function markNotificationRead(Request $request, string $id) { return resolve(NotificationController::class)->markAsRead($request, $id); }
    public function markAllNotificationsRead(Request $request) { return resolve(NotificationController::class)->markAllAsRead($request); }
    public function clearNotifications(Request $request) { return resolve(NotificationController::class)->clearAll($request); }

    // Subscription & Billing delegations
    public function getSubscription(Request $request) { return resolve(SubscriptionController::class)->getSubscription($request); }
    public function changePlan(Request $request) { return resolve(SubscriptionController::class)->changePlan($request); }

    // Platform-wide active announcements for clinic users
    public function getActiveAnnouncements()
    {
        $announcements = \App\Models\PlatformAnnouncement::currentlyVisible()
            ->orderByRaw("CASE WHEN type = 'maintenance' THEN 0 WHEN type = 'warning' THEN 1 ELSE 2 END")
            ->latest('created_at')
            ->get(['id', 'title', 'message', 'type', 'starts_at', 'ends_at', 'created_at']);

        return response()->json($announcements);
    }
}
