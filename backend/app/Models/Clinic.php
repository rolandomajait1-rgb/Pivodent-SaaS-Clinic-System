<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;

class Clinic extends Model
{
    use HasFactory, SoftDeletes;

    protected $fillable = [
        'tenant_id',
        'clinic_name',
        'owner_name',
        'email',
        'contact_number',
        'address',
        'business_permit',
        'prc_license',
        'logo_url',
        'timezone',
        'branding_settings',
        'notification_settings',
        'operating_hours',
        'status',
    ];

    protected $casts = [
        'branding_settings' => 'array',
        'notification_settings' => 'array',
        'operating_hours' => 'array',
        'created_at' => 'datetime',
        'updated_at' => 'datetime',
        'deleted_at' => 'datetime',
    ];

    protected $appends = [
        'slug',
        'public_booking_url',
    ];

    /**
     * Get the tenant that owns the clinic.
     */
    public function tenant(): BelongsTo
    {
        return $this->belongsTo(Tenant::class);
    }

    /**
     * Get the subscription for the clinic.
     */
    public function subscription(): HasOne
    {
        return $this->hasOne(Subscription::class)->latest();
    }

    /**
     * Get the active subscription for the clinic.
     */
    public function activeSubscription(): HasOne
    {
        return $this->hasOne(Subscription::class)
            ->where(function ($q) {
                $q->where('status', 'active')
                  ->orWhere('status', 'trial');
            });
    }

    /**
     * Get the FB page integration for the clinic.
     */
    public function fbPageIntegration(): HasOne
    {
        return $this->hasOne(FbPageIntegration::class);
    }

    /**
     * Get the staff for the clinic.
     */
    public function staff(): HasMany
    {
        return $this->hasMany(ClinicStaff::class);
    }

    /**
     * Get the services for the clinic.
     */
    public function services(): HasMany
    {
        return $this->hasMany(DentalService::class);
    }

    /**
     * Get the patients for the clinic.
     */
    public function patients(): HasMany
    {
        return $this->hasMany(Patient::class);
    }

    /**
     * Get the appointments for the clinic.
     */
    public function appointments(): HasMany
    {
        return $this->hasMany(Appointment::class);
    }

    /**
     * Get the FAQs for the clinic.
     */
    public function faqs(): HasMany
    {
        return $this->hasMany(ClinicFaq::class);
    }

    /**
     * Check if clinic is active
     */
    public function isActive(): bool
    {
        return $this->status === 'active';
    }

    /**
     * Check if clinic has active subscription (active or unexpired trial)
     */
    public function hasActiveSubscription(): bool
    {
        if (!in_array(strtolower((string) $this->status), ['active', 'trial'], true)) {
            return false;
        }

        $subscription = $this->subscription()->first();
        if (!$subscription) {
            return false;
        }

        if (!in_array($subscription->status, ['active', 'trial'], true)) {
            return false;
        }

        if ($subscription->status === 'trial' && $subscription->trial_ends_at && $subscription->trial_ends_at->isPast()) {
            return false;
        }

        if ($subscription->end_date && $subscription->end_date->isPast()) {
            return false;
        }

        return true;
    }

    /**
     * Redact sensitive SMTP credentials when serializing clinic data to JSON/arrays.
     */
    public function toArray(): array
    {
        $array = parent::toArray();

        if (isset($array['notification_settings']) && is_array($array['notification_settings'])) {
            $hasSmtpPassword = !empty($array['notification_settings']['smtp_password']);
            unset($array['notification_settings']['smtp_password']);
            if ($hasSmtpPassword) {
                $array['notification_settings']['has_smtp_password'] = true;
            }
        }

        return $array;
    }

    /**
     * Get clinic slug for public booking portal.
     */
    public function getSlugAttribute(): string
    {
        return $this->tenant?->subdomain ?: \Illuminate\Support\Str::slug($this->clinic_name ?: 'clinic-' . $this->id);
    }

    /**
     * Get public booking URL attribute for JSON serialization.
     */
    public function getPublicBookingUrlAttribute(): string
    {
        return $this->getPublicBookingUrl();
    }

    /**
     * Get the full public booking URL for this clinic.
     */
    public function getPublicBookingUrl(): string
    {
        $baseUrl = config('app.frontend_url');

        // If frontend_url is not set or points to localhost, but app.url is an HTTPS public URL (e.g. ngrok/production),
        // use app.url so external mobile Messenger users can reach the portal.
        $appUrl = config('app.url', '');
        if (empty($baseUrl) || str_contains($baseUrl, 'localhost') || str_contains($baseUrl, '127.0.0.1')) {
            if (!empty($appUrl) && str_starts_with($appUrl, 'https://')) {
                $baseUrl = $appUrl;
            } else {
                $baseUrl = $baseUrl ?: 'http://localhost:5173';
            }
        }

        return rtrim($baseUrl, '/') . '/book/' . $this->slug;
    }
}
