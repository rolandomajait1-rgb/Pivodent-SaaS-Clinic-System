<?php

namespace App\Http\Controllers\Clinic;

use App\Http\Controllers\Controller;
use App\Models\{Clinic, Patient, Appointment, ChatSession, Notification};
use App\Services\{FacebookService, MessengerService, MailService};
use Carbon\Carbon;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\{Cache, Gate, Log};
use Illuminate\Support\Str;

class IntegrationController extends Controller
{
    private function authorizeSettingsAccess(): ?\Illuminate\Http\JsonResponse
    {
        if (Gate::has('manage-clinic-settings') && !Gate::allows('manage-clinic-settings')) {
            return response()->json([
                'message' => 'Unauthorized: Only clinic owners and administrators can manage integrations.'
            ], 403);
        }
        return null;
    }

    private function authorizeInboxAccess(): ?\Illuminate\Http\JsonResponse
    {
        if (Gate::has('manage-inbox') && !Gate::allows('manage-inbox')) {
            return response()->json([
                'message' => 'Unauthorized: Only clinic owners and administrators can access Messenger Inbox.'
            ], 403);
        }
        return null;
    }

    /**
     * Generate Facebook OAuth Authorization URL
     */
    public function getFacebookAuthUrl(Request $request)
    {
        if ($denied = $this->authorizeSettingsAccess()) return $denied;
        try {
            $facebookService = new FacebookService();
            $state = Str::random(32);
            
            if ($denied = $this->authorizeSettingsAccess()) return $denied;

        $clinicId = $request->user()->clinic_id;
            Cache::put("facebook_oauth_state_{$clinicId}", $state, now()->addMinutes(10));

            $authUrl = $facebookService->getAuthorizationUrl($state);

            return response()->json([
                'auth_url' => $authUrl,
                'url' => $authUrl,
                'state' => $state
            ]);
        } catch (\Exception $e) {
            Log::error('Facebook auth URL generation failed: ' . $e->getMessage());
            return response()->json([
                'message' => 'Failed to generate Facebook authorization URL.'
            ], 500);
        }
    }

    /**
     * Handle Facebook OAuth callback
     */
    public function handleFacebookCallback(Request $request)
    {
        if ($denied = $this->authorizeSettingsAccess()) return $denied;

        $clinicId = $request->user()->clinic_id;

        $request->validate([
            'code' => 'required|string',
            'state' => 'required|string',
        ]);

        try {
            $storedState = Cache::get("facebook_oauth_state_{$clinicId}");
            if (!$storedState || $request->state !== $storedState) {
                throw new \Exception('Invalid state parameter');
            }

            Cache::forget("facebook_oauth_state_{$clinicId}");

            $facebookService = new FacebookService();
            $tokenData = $facebookService->exchangeCodeForToken($request->code);
            $userAccessToken = $tokenData['access_token'] ?? null;

            if (!$userAccessToken) {
                throw new \Exception('Failed to obtain access token');
            }

            $pages = $facebookService->getUserPages($userAccessToken);

            if (empty($pages)) {
                throw new \Exception('No Facebook pages found for this account');
            }

            return response()->json([
                'message' => 'Facebook pages retrieved successfully',
                'pages' => $pages,
            ]);
        } catch (\Exception $e) {
            Log::error('Facebook callback failed: ' . $e->getMessage());
            return response()->json([
                'message' => 'Facebook authentication failed. Please try again.'
            ], 400);
        }
    }

    /**
     * Connect a specific Facebook page to clinic
     */
    public function connectFacebookPage(Request $request)
    {
        if ($denied = $this->authorizeSettingsAccess()) return $denied;

        $clinicId = $request->user()->clinic_id;

        $request->validate([
            'page_id' => 'required|digits_between:5,30',
            'page_name' => 'required|string|max:255',
            'page_access_token' => 'required|string|max:1024',
        ]);

        try {
            $clinic = Clinic::findOrFail($clinicId);
            $facebookService = new FacebookService();

            $verifyToken = 'dental_' . Str::random(32);

            $integration = $facebookService->connectPage(
                $clinic,
                $request->page_id,
                $request->page_name,
                $request->page_access_token,
                $verifyToken
            );

            try {
                $facebookService->setupWebhook(
                    $request->page_id,
                    $request->page_access_token,
                    url('/api/webhook/dental'),
                    $verifyToken
                );
            } catch (\Exception $webEx) {
                Log::error("Failed to auto-subscribe page to webhook: " . $webEx->getMessage());
            }

            return response()->json([
                'message' => 'Facebook page connected successfully',
                'integration' => $integration
            ]);
        } catch (\Exception $e) {
            Log::error('Facebook page connection failed: ' . $e->getMessage());
            return response()->json([
                'message' => 'Failed to connect Facebook page. Please verify your credentials and try again.'
            ], 400);
        }
    }

    /**
     * Disconnect Facebook page from clinic
     */
    public function disconnectFacebookPage(Request $request)
    {
        if ($denied = $this->authorizeSettingsAccess()) return $denied;

        $clinicId = $request->user()->clinic_id;

        try {
            $clinic = Clinic::findOrFail($clinicId);
            $facebookService = new FacebookService();
            $facebookService->disconnectPage($clinic);

            return response()->json([
                'message' => 'Facebook page disconnected successfully'
            ]);
        } catch (\Exception $e) {
            Log::error('Facebook page disconnection failed: ' . $e->getMessage());
            return response()->json([
                'message' => 'Failed to disconnect Facebook page. Please try again.'
            ], 400);
        }
    }

    /**
     * Get Facebook page details
     */
    public function getFacebookPageDetails(Request $request)
    {
        if ($denied = $this->authorizeSettingsAccess()) return $denied;

        $clinicId = $request->user()->clinic_id;

        try {
            $clinic = Clinic::with('fbPageIntegration')->findOrFail($clinicId);
            
            if (!$clinic->fbPageIntegration || !$clinic->fbPageIntegration->is_active) {
                return response()->json([
                    'message' => 'No active Facebook page integration found'
                ], 404);
            }

            $facebookService = new FacebookService();
            $pageDetails = $facebookService->getPageDetails(
                $clinic->fbPageIntegration->fb_page_id,
                $clinic->fbPageIntegration->page_access_token
            );

            return response()->json([
                'message' => 'Page details retrieved successfully',
                'page' => $pageDetails
            ]);
        } catch (\Exception $e) {
            Log::error('Failed to get Facebook page details: ' . $e->getMessage());
            return response()->json([
                'message' => 'Failed to retrieve Facebook page details.'
            ], 400);
        }
    }

    /**
     * Validate Facebook page access token
     */
    public function validateFacebookToken(Request $request)
    {
        if ($denied = $this->authorizeSettingsAccess()) return $denied;

        $clinicId = $request->user()->clinic_id;

        $request->validate([
            'page_id' => 'required|digits_between:5,30',
            'page_access_token' => 'required|string|max:1024',
        ]);

        try {
            $facebookService = new FacebookService();
            $isValid = $facebookService->validatePageToken(
                $request->page_id,
                $request->page_access_token
            );

            return response()->json([
                'valid' => $isValid,
                'message' => $isValid ? 'Token is valid' : 'Token is invalid'
            ]);
        } catch (\Exception $e) {
            Log::error('Token validation failed: ' . $e->getMessage());
            return response()->json([
                'valid' => false,
                'message' => 'Token validation failed.'
            ], 400);
        }
    }

    /**
     * Test webhook connection
     */
    public function testFacebookWebhook(Request $request)
    {
        if ($denied = $this->authorizeSettingsAccess()) return $denied;

        $clinicId = $request->user()->clinic_id;

        try {
            $clinic = Clinic::with('fbPageIntegration')->findOrFail($clinicId);
            
            if (!$clinic->fbPageIntegration || !$clinic->fbPageIntegration->is_active) {
                return response()->json([
                    'message' => 'No active Facebook page integration found'
                ], 404);
            }

            $facebookService = new FacebookService();
            $success = $facebookService->testWebhook(
                $clinic->fbPageIntegration->fb_page_id,
                $clinic->fbPageIntegration->page_access_token
            );

            return response()->json([
                'message' => $success ? 'Webhook test successful' : 'Webhook test failed',
                'success' => $success
            ]);
        } catch (\Exception $e) {
            Log::error('Webhook test failed: ' . $e->getMessage());
            return response()->json([
                'message' => 'Webhook test failed.',
                'success' => false
            ], 400);
        }
    }

    /**
     * Get dynamic Messenger / Patient Inbox conversations for the clinic
     */
    public function getInboxConversations(Request $request)
    {
        if ($denied = $this->authorizeInboxAccess()) return $denied;

        $clinicId = $request->user()->clinic_id;

        $palettes = [
            ['bg' => '#c6e8d3', 'color' => '#305534', 'hBg' => '#dff2ef', 'hColor' => '#346461'],
            ['bg' => '#eee9f6', 'color' => '#76639f', 'hBg' => '#eee9f6', 'hColor' => '#76639f'],
            ['bg' => '#f8ecd9', 'color' => '#a06f31', 'hBg' => '#f8ecd9', 'hColor' => '#a06f31'],
            ['bg' => '#e0f3f1', 'color' => '#197d78', 'hBg' => '#e0f3f1', 'hColor' => '#197d78'],
            ['bg' => '#e8eff9', 'color' => '#527cb1', 'hBg' => '#e8eff9', 'hColor' => '#527cb1'],
        ];

        $patients = Patient::where('clinic_id', $clinicId)
            ->with([
                'appointments' => function ($q) {
                    $q->with('service')->orderByDesc('appointment_date')->orderByDesc('appointment_time');
                },
                'latestChatSession'
            ])
            ->orderByDesc('updated_at')
            ->take(50)
            ->get();

        $allSessions = ChatSession::where('clinic_id', $clinicId)
            ->orderByDesc('last_interaction_at')
            ->limit(200)
            ->get();

        $conversations = [];
        foreach ($patients as $idx => $patient) {
            $palette = $palettes[$idx % count($palettes)];
            $session = $patient->latestChatSession
                ?? $allSessions->first(fn ($s) => $s->patient_id === $patient->id || (!empty($patient->fb_messenger_id) && $s->fb_messenger_id === $patient->fb_messenger_id));

            if ($session && !$session->patient_id) {
                $session->update(['patient_id' => $patient->id]);
            }

            $appointments = $patient->appointments ?? collect();
            $latestAppt = $appointments->first();
            $completedVisits = $appointments->filter(fn ($a) => strtolower($a->status ?? '') === 'completed');
            $noShowCount = $appointments->filter(fn ($a) => in_array(strtolower($a->status ?? ''), ['no_show', 'no-show', 'cancelled']))->count();

            $name = $patient->full_name ?: 'Online Patient';
            $parts = preg_split('/\s+/', trim($name));
            $initials = count($parts) > 1
                ? strtoupper(substr($parts[0], 0, 1) . substr(end($parts), 0, 1))
                : strtoupper(substr($name, 0, 2));

            $fbId = $patient->fb_messenger_id ?? '';
            $isFb = !empty($fbId) && !str_starts_with($fbId, 'walkin_') && !str_starts_with($fbId, 'web_') && !str_starts_with($fbId, 'email_');
            $channel = $isFb ? 'Messenger' : (!empty($patient->email) ? 'Email' : 'Messenger');
            $contactHandle = !empty($patient->contact_number)
                ? $patient->contact_number
                : (!empty($patient->email) ? $patient->email : ($isFb ? 'Facebook Messenger' : 'Online Patient'));

            $messages = [];

            // 1. Always build natural conversation intro from the patient's appointment booking
            if ($latestAppt) {
                $svcName = $latestAppt->service?->service_name ?? 'Dental Consultation';
                $apptDateFormatted = Carbon::parse($latestAppt->appointment_date)->format('F j, Y');
                $apptTimeFormatted = Carbon::parse($latestAppt->appointment_time)->format('g:i A');
                $createdTime = $latestAppt->created_at ? $latestAppt->created_at->format('g:i A') : '09:00 AM';

                $messages[] = [
                    'id' => "appt_req_{$latestAppt->id}",
                    'sender' => 'patient',
                    'text' => $latestAppt->reason_for_visit && strtolower($latestAppt->reason_for_visit) !== strtolower($svcName)
                        ? "Hello! I would like to book an appointment for {$svcName} on {$apptDateFormatted} at {$apptTimeFormatted}. ({$latestAppt->reason_for_visit})"
                        : "Hello! I would like to book an appointment for {$svcName} on {$apptDateFormatted} at {$apptTimeFormatted}.",
                    'time' => $createdTime,
                ];

                $statusLower = strtolower($latestAppt->status ?? 'pending');
                if ($statusLower === 'pending') {
                    $botText = "Hi {$name}! We received your appointment request for {$svcName} on {$apptDateFormatted} at {$apptTimeFormatted}. Our clinic staff is reviewing your schedule now.";
                } elseif ($statusLower === 'approved') {
                    $botText = "Hi {$name}! Good news — your appointment for {$svcName} on {$apptDateFormatted} at {$apptTimeFormatted} is confirmed. We look forward to seeing you at the clinic!";
                } elseif ($statusLower === 'completed') {
                    $botText = "Thank you for visiting us for your {$svcName} on {$apptDateFormatted}, {$name}! Let us know if you have any follow-up questions.";
                } elseif ($statusLower === 'cancelled') {
                    $botText = "Hi {$name}, your {$svcName} appointment on {$apptDateFormatted} at {$apptTimeFormatted} has been cancelled. Message us anytime if you would like to pick a new schedule.";
                } else {
                    $botText = "Hi {$name}! Your {$svcName} appointment is scheduled for {$apptDateFormatted} at {$apptTimeFormatted}.";
                }

                $messages[] = [
                    'id' => "bot_reply_{$latestAppt->id}",
                    'sender' => 'bot',
                    'text' => $botText,
                    'time' => $createdTime,
                ];

                if ($statusLower === 'pending') {
                    $messages[] = [
                        'id' => "bot_guide_{$latestAppt->id}",
                        'sender' => 'bot',
                        'text' => "Once our dentist or front-desk staff approves your schedule, I will immediately send your appointment confirmation here in our chat.",
                        'time' => $createdTime,
                    ];
                }
            }

            // 2. Append all real patient, bot, & staff messages stored in ChatSession context_data['chat_history'] and Cache
            $sessionHistory = $session ? ($session->getContext('chat_history', []) ?? []) : [];
            $cachedHistory = Cache::get("inbox_chat_history_{$clinicId}_patient_{$patient->id}", []);
            $mergedHistory = array_merge(
                is_array($sessionHistory) ? $sessionHistory : [],
                is_array($cachedHistory) ? $cachedHistory : []
            );

            $seenIds = [];
            $seenTexts = [];
            foreach ($mergedHistory as $mIdx => $entry) {
                $msgId = $entry['id'] ?? "hist_{$patient->id}_{$mIdx}";
                $text = trim((string) ($entry['text'] ?? ''));
                $sender = $entry['sender'] ?? 'patient';
                $dedupKey = "{$sender}::{$text}::" . ($entry['time'] ?? '');
                if ($text === '' || isset($seenIds[$msgId]) || isset($seenTexts[$dedupKey])) {
                    continue;
                }
                $seenIds[$msgId] = true;
                $seenTexts[$dedupKey] = true;
                $messages[] = [
                    'id' => $msgId,
                    'sender' => $sender,
                    'text' => $text,
                    'time' => $entry['time'] ?? '',
                    'quickReplies' => $entry['quickReplies'] ?? null,
                ];
            }

            if (empty($messages)) {
                $messages[] = [
                    'id' => "init_{$patient->id}",
                    'sender' => 'bot',
                    'text' => "Hello {$name}! Welcome to our dental clinic. How can we help you today?",
                    'time' => $patient->created_at ? $patient->created_at->format('g:i A') : '09:00 AM',
                ];
            }

            $lastMsg = end($messages);
            $lastInteraction = $session?->last_interaction_at
                ?? $latestAppt?->updated_at
                ?? $patient->updated_at
                ?? now();

            $isPendingAppt = $latestAppt && strtolower($latestAppt->status ?? '') === 'pending';
            $resolved = $session ? (bool) $session->getContext('resolved', false) : !$isPendingAppt;
            $needsStaff = $session
                ? (bool) $session->getContext('needs_staff', $isPendingAppt)
                : $isPendingAppt;
            $unread = $session
                ? (bool) $session->getContext('unread', $isPendingAppt)
                : $isPendingAppt;

            $linkedAppointment = $latestAppt
                ? ucfirst(strtolower($latestAppt->status ?? 'Scheduled')) . ' · ' . Carbon::parse($latestAppt->appointment_date)->format('M j') . ' at ' . Carbon::parse($latestAppt->appointment_time)->format('g:i A')
                : 'No active booking';

            $lastCompleted = $completedVisits->first();
            $lastVisitStr = $lastCompleted
                ? Carbon::parse($lastCompleted->appointment_date)->format('d M Y')
                : 'No previous visit';

            $conversations[] = [
                'id' => "patient_{$patient->id}",
                'patientId' => $patient->id,
                'appointmentId' => $latestAppt?->id,
                'appointmentStatus' => $latestAppt?->status,
                'name' => $name,
                'initials' => $initials,
                'avatarBg' => $palette['bg'],
                'avatarColor' => $palette['color'],
                'headerAvatarBg' => $palette['hBg'],
                'headerAvatarColor' => $palette['hColor'],
                'time' => Carbon::parse($lastInteraction)->diffForHumans(null, true, true),
                'updatedAtIso' => Carbon::parse($lastInteraction)->toISOString(),
                'channel' => $channel,
                'source' => $isFb ? 'Facebook Messenger' : 'Online Booking Portal',
                'contactHandle' => $contactHandle,
                'classification' => $completedVisits->count() > 0 ? 'Returning' : 'New',
                'needsStaff' => $needsStaff && !$resolved,
                'unread' => $unread && !$resolved,
                'resolved' => $resolved,
                'linkedAppointment' => $linkedAppointment,
                'requestedService' => $latestAppt?->service?->service_name ?? 'General Consultation',
                'lastVisit' => $lastVisitStr,
                'noShowCount' => $noShowCount,
                'phone' => $patient->contact_number ?: 'N/A',
                'email' => $patient->email ?: '',
                'fbMessengerId' => $isFb ? $fbId : null,
                'preview' => $lastMsg['text'] ?? 'No messages yet',
                'messages' => $messages,
            ];
        }

        // Also include unlinked Facebook ChatSessions (visitors who messaged the bot before creating a Patient row)
        $unlinkedSessions = $allSessions->filter(fn ($s) => empty($s->patient_id))->take(15);

        foreach ($unlinkedSessions as $uIdx => $uSession) {
            $palette = $palettes[($uIdx + 2) % count($palettes)];
            $guestName = $uSession->getContext('form_name') ?: 'Facebook Visitor';
            $chatHistory = $uSession->getContext('chat_history', []);
            $lastMsgText = $uSession->getContext('last_message', 'Hello, I have a question about dental services.');

            $messages = is_array($chatHistory) && count($chatHistory) > 0
                ? $chatHistory
                : [
                    [
                        'id' => "u_msg_{$uSession->id}",
                        'sender' => 'patient',
                        'text' => $lastMsgText,
                        'time' => $uSession->last_interaction_at ? $uSession->last_interaction_at->format('g:i A') : 'Recently',
                    ],
                ];

            $resolved = (bool) $uSession->getContext('resolved', false);
            $conversations[] = [
                'id' => "session_{$uSession->id}",
                'patientId' => null,
                'sessionId' => $uSession->id,
                'appointmentId' => null,
                'appointmentStatus' => null,
                'name' => $guestName,
                'initials' => 'FV',
                'avatarBg' => $palette['bg'],
                'avatarColor' => $palette['color'],
                'headerAvatarBg' => $palette['hBg'],
                'headerAvatarColor' => $palette['hColor'],
                'time' => $uSession->last_interaction_at ? $uSession->last_interaction_at->diffForHumans(null, true, true) : '1m',
                'updatedAtIso' => ($uSession->last_interaction_at ?? now())->toISOString(),
                'channel' => 'Messenger',
                'source' => 'Facebook Messenger',
                'contactHandle' => $uSession->getContext('form_contact', 'Facebook Messenger'),
                'classification' => 'New',
                'needsStaff' => !$resolved,
                'unread' => (bool) $uSession->getContext('unread', true) && !$resolved,
                'resolved' => $resolved,
                'linkedAppointment' => 'Inquiring via Messenger',
                'requestedService' => 'Dental Consultation',
                'lastVisit' => 'No previous visit',
                'noShowCount' => 0,
                'phone' => $uSession->getContext('form_contact', 'N/A'),
                'email' => '',
                'fbMessengerId' => $uSession->fb_messenger_id,
                'preview' => $lastMsgText,
                'messages' => $messages,
            ];
        }

        usort($conversations, fn ($a, $b) => strcmp($b['updatedAtIso'] ?? '', $a['updatedAtIso'] ?? ''));

        return response()->json([
            'conversations' => $conversations,
        ]);
    }

    /**
     * Send a real reply from the dashboard Inbox to the patient (via Facebook Messenger and/or Email) and persist to chat history
     */
    public function sendInboxReply(Request $request)
    {
        if ($denied = $this->authorizeInboxAccess()) return $denied;

        $clinicId = $request->user()->clinic_id;
        $request->validate([
            'conversation_id' => ['required', 'string', 'regex:/^(patient|session)_\d+$/'],
            'message' => 'required|string|max:2000',
        ]);

        $clinic = Clinic::with('fbPageIntegration')->findOrFail($clinicId);
        $convId = $request->conversation_id;
        $messageText = trim($request->message);
        $nowTime = now()->format('g:i A');

        $patient = null;
        $session = null;

        if (str_starts_with($convId, 'patient_')) {
            $patientId = (int) str_replace('patient_', '', $convId);
            $patient = Patient::where('clinic_id', $clinicId)->find($patientId);
            if ($patient) {
                $session = ChatSession::where('clinic_id', $clinicId)
                    ->where(function ($q) use ($patient) {
                        $q->where('patient_id', $patient->id);
                        if (!empty($patient->fb_messenger_id)) {
                            $q->orWhere('fb_messenger_id', $patient->fb_messenger_id);
                        }
                    })
                    ->latest('last_interaction_at')
                    ->first();

                if (!$session) {
                    $session = ChatSession::create([
                        'clinic_id' => $clinicId,
                        'patient_id' => $patient->id,
                        'fb_messenger_id' => $patient->fb_messenger_id ?: 'walkin_' . $patient->id,
                        'session_id' => Str::uuid(),
                        'current_step' => 'main_menu',
                        'context_data' => ['dpa_agreed' => true],
                        'last_interaction_at' => now(),
                    ]);
                } elseif (!$session->patient_id) {
                    $session->update(['patient_id' => $patient->id]);
                }
            }
        } elseif (str_starts_with($convId, 'session_')) {
            $sessionId = (int) str_replace('session_', '', $convId);
            $session = ChatSession::where('clinic_id', $clinicId)->find($sessionId);
            if ($session && $session->patient_id) {
                $patient = Patient::where('clinic_id', $clinicId)->find($session->patient_id);
            }
        }

        if (!$patient && !$session) {
            return response()->json([
                'success' => false,
                'message' => 'Conversation not found.'
            ], 404);
        }

        $deliveredVia = 'Dashboard Log';

        // 1. Dispatch via Facebook Messenger if patient/session has a real Facebook PSID & active integration
        $fbId = $patient?->fb_messenger_id ?? $session?->fb_messenger_id;
        $isRealFb = !empty($fbId) && !str_starts_with($fbId, 'walkin_') && !str_starts_with($fbId, 'web_') && !str_starts_with($fbId, 'email_');
        $integration = $clinic->fbPageIntegration;

        if ($isRealFb && $integration && $integration->is_active && !empty($integration->page_access_token)) {
            try {
                $messengerService = resolve(MessengerService::class);
                $sent = $messengerService->sendTextMessage($fbId, $messageText, $integration, 'CONFIRMED_VISIT_UPDATE', 'staff');
                if ($sent) {
                    $deliveredVia = 'Facebook Messenger';
                }
            } catch (\Exception $e) {
                Log::warning('Inbox Messenger dispatch warning: ' . $e->getMessage());
            }
        }

        // 2. Fallback or parallel dispatch via Email if patient has email and Messenger wasn't used
        if ($deliveredVia === 'Dashboard Log' && $patient && !empty($patient->email)) {
            try {
                $mailService = resolve(MailService::class);
                $sentEmail = $mailService->sendEmail(
                    $patient->email,
                    "Message from {$clinic->clinic_name}",
                    $messageText,
                    $clinic->clinic_name,
                    $clinic
                );
                if ($sentEmail) {
                    $deliveredVia = 'Email';
                }
            } catch (\Exception $e) {
                Log::warning('Inbox Email dispatch warning: ' . $e->getMessage());
            }
        }

        // 3. Persist message in ChatSession context_data['chat_history']
        $newMsg = [
            'id' => 'staff_' . uniqid(),
            'sender' => 'staff',
            'text' => $messageText,
            'time' => $nowTime,
            'created_at' => now()->toISOString(),
        ];

        if ($session) {
            $history = $session->getContext('chat_history', []);
            if (!is_array($history)) {
                $history = [];
            }
            $history[] = $newMsg;
            $session->setContext('chat_history', array_slice($history, -40));
            $session->setContext('unread', false);
        }

        if ($patient) {
            $cacheKey = "inbox_chat_history_{$clinicId}_patient_{$patient->id}";
            $cached = Cache::get($cacheKey, []);
            if (!is_array($cached)) {
                $cached = [];
            }
            $cached[] = $newMsg;
            Cache::put($cacheKey, array_slice($cached, -40), now()->addDays(30));
            $patient->touch();
        }

        return response()->json([
            'success' => true,
            'delivered_via' => $deliveredVia,
            'message' => $newMsg,
        ]);
    }

    /**
     * Mark an Inbox conversation as read or resolved
     */
    public function updateInboxConversationStatus(Request $request)
    {
        if ($denied = $this->authorizeInboxAccess()) return $denied;

        $clinicId = $request->user()->clinic_id;
        $request->validate([
            'conversation_id' => ['required', 'string', 'regex:/^(patient|session)_\d+$/'],
            'unread' => 'nullable|boolean',
            'resolved' => 'nullable|boolean',
            'needs_staff' => 'nullable|boolean',
        ]);

        $convId = $request->conversation_id;
        $session = null;

        if (str_starts_with($convId, 'patient_')) {
            $patientId = (int) str_replace('patient_', '', $convId);
            $patient = Patient::where('clinic_id', $clinicId)->find($patientId);
            if ($patient) {
                $session = ChatSession::where('clinic_id', $clinicId)
                    ->where('patient_id', $patient->id)
                    ->latest('last_interaction_at')
                    ->first();

                if (!$session) {
                    $session = ChatSession::create([
                        'clinic_id' => $clinicId,
                        'patient_id' => $patient->id,
                        'fb_messenger_id' => $patient->fb_messenger_id ?: 'walkin_' . $patient->id,
                        'session_id' => Str::uuid(),
                        'current_step' => 'main_menu',
                        'context_data' => ['dpa_agreed' => true],
                        'last_interaction_at' => now(),
                    ]);
                } elseif (!$session->patient_id) {
                    $session->update(['patient_id' => $patient->id]);
                }
            }
        } elseif (str_starts_with($convId, 'session_')) {
            $sessionId = (int) str_replace('session_', '', $convId);
            $session = ChatSession::where('clinic_id', $clinicId)->find($sessionId);
        }

        if (!$session) {
            return response()->json([
                'success' => false,
                'message' => 'Conversation not found.'
            ], 404);
        }

        if ($session) {
            if ($request->has('unread')) {
                $session->setContext('unread', (bool) $request->boolean('unread'));
            }
            if ($request->has('resolved')) {
                $session->setContext('resolved', (bool) $request->boolean('resolved'));
                if ($request->boolean('resolved')) {
                    $session->setContext('needs_staff', false);
                    $session->setContext('unread', false);
                }
            }
            if ($request->has('needs_staff')) {
                $session->setContext('needs_staff', (bool) $request->boolean('needs_staff'));
            }
        }

        return response()->json(['success' => true]);
    }
}
