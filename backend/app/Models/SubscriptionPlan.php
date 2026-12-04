<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class SubscriptionPlan extends Model
{
    use HasFactory;

    protected $fillable = [
        'plan_name',
        'plan_code',
        'monthly_price',
        'appointment_limit',
        'staff_limit',
        'branch_limit',
        'features',
        'is_active',
        'trial_days',
    ];

    protected $casts = [
        'monthly_price' => 'decimal:2',
        'features' => 'array',
        'is_active' => 'boolean',
        'created_at' => 'datetime',
        'updated_at' => 'datetime',
    ];

    /**
     * Normalize features attribute so double-encoded JSON strings or key-value objects
     * are always returned as a clean array of strings.
     */
    public function getFeaturesAttribute($value): array
    {
        $decoded = $value;
        if (is_string($decoded)) {
            $decoded = json_decode($decoded, true);
            if (is_string($decoded)) {
                $decoded = json_decode($decoded, true);
            }
        }

        if (!is_array($decoded)) {
            return [];
        }

        // If it's a sequential list of strings, return as-is
        if (array_is_list($decoded)) {
            return array_values(array_filter(array_map('strval', $decoded)));
        }

        // If it's an associative key-value object (e.g. dentists_text, pdf_export), flatten to readable strings
        $list = [];
        foreach ($decoded as $key => $val) {
            if (is_string($val) && trim($val) !== '') {
                $list[] = trim($val);
            } elseif ($val === true) {
                $list[] = str_replace('_', ' ', (string) $key);
            }
        }

        return $list;
    }

    /**
     * Get the subscriptions for the plan.
     */
    public function subscriptions(): HasMany
    {
        return $this->hasMany(Subscription::class);
    }

    /**
     * Check if plan has unlimited appointments
     */
    public function hasUnlimitedAppointments(): bool
    {
        return $this->appointment_limit === null;
    }

    /**
     * Check if plan has specific feature
     */
    public function hasFeature(string $feature): bool
    {
        $features = $this->features ?? [];
        return in_array($feature, $features, true) || array_key_exists($feature, $features);
    }
}
