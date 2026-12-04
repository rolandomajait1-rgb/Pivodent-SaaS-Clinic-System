<?php

namespace App\Http\Controllers;

use App\Models\Clinic;
use Illuminate\Http\Request;
use Illuminate\Support\Str;

class PublicRedirectController extends Controller
{
    public function index()
    {
        return response()->json([
            'message' => 'Pivodent Headless API is running.',
            'frontend_url' => config('app.frontend_url', 'http://localhost:5173'),
        ]);
    }

    public function privacyPolicy()
    {
        return response(
            "<h1>Privacy Policy - Dental Appointment System</h1>
            <p>This dental appointment chatbot collects your name, contact number, address, age, and medical history for appointment booking purposes only.</p>
            <p>Your data is stored securely and will not be shared with third parties.</p>
            <p>For concerns, contact us through our Facebook Page.</p>",
            200,
            ['Content-Type' => 'text/html']
        );
    }

    public function bookDefault()
    {
        $clinic = Clinic::with('tenant')->first();
        $slug = $clinic?->slug ?: 'pivodent';

        return redirect()->route('public.booking', ['clinicSlug' => $slug]);
    }

    public function bookClinic(Request $request, string $clinicSlug)
    {
        $frontendUrl = config('app.frontend_url', 'http://localhost:5173');

        // If request is made directly to backend port 8000, redirect to frontend booking portal
        $currentHost = $request->getHttpHost();
        if (str_contains($currentHost, ':8000') || str_contains($currentHost, '127.0.0.1:8000') || str_contains($currentHost, 'localhost:8000')) {
            return redirect(rtrim($frontendUrl, '/') . '/book/' . $clinicSlug);
        }

        $clinicQuery = Clinic::query();
        if (ctype_digit($clinicSlug)) {
            $clinicQuery->where('id', (int) $clinicSlug);
        } else {
            $clinicQuery->whereHas('tenant', fn ($q) => $q->where('subdomain', $clinicSlug));
        }

        $clinic = $clinicQuery->first();

        if (!$clinic && !ctype_digit($clinicSlug)) {
            $clinic = Clinic::select(['id', 'clinic_name'])
                ->cursor()
                ->first(fn ($c) => Str::slug($c->clinic_name) === $clinicSlug);
        }

        if (!$clinic) {
            return response('Clinic not found', 404);
        }

        return redirect(rtrim($frontendUrl, '/') . '/book/' . $clinicSlug);
    }

    public function tenantPing()
    {
        return response()->json([
            'success' => true,
            'tenant_id' => tenant('id'),
            'schema' => config('database.default') === 'pgsql' ? 'clinic_' . tenant('id') . '_schema' : 'isolated_db',
            'message' => 'Tenant environment active and isolated.',
        ]);
    }
}
