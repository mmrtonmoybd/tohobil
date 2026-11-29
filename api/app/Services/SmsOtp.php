<?php

namespace App\Services;

use App\Services\Sms\LogSmsGateway;
use App\Services\Sms\SmsGateway;
use CodeIgniter\Database\BaseConnection;

/**
 * Text-message one-time codes for password reset, phone verification and
 * phone change. Off until an admin turns on "sms_enabled" and a driver that
 * can run in this environment is chosen. Admin TOTP is a separate system.
 */
final class SmsOtp
{
    public const PURPOSES = ['reset', 'verify', 'phone_change', 'delete'];
    private const TTL_SECONDS = 600;
    private const MAX_ATTEMPTS = 5;

    public function __construct(private readonly BaseConnection $db)
    {
    }

    public static function enabled(?BaseConnection $db = null): bool
    {
        return (new self($db ?? db_connect()))->gateway() !== null;
    }

    public function gateway(): ?SmsGateway
    {
        if ($this->config('sms_enabled') !== 'true') {
            return null;
        }

        return match ($this->config('sms_driver', 'log')) {
            // The log driver hands out a fixed code, so production refuses it.
            'log' => ENVIRONMENT === 'production' ? null : new LogSmsGateway(),
            default => null,
        };
    }

    /** Creates and sends a code. Returns false when SMS is off or delivery fails. */
    public function send(string $phone, string $purpose, ?int $userId = null): bool
    {
        $gateway = $this->gateway();
        if ($gateway === null || !in_array($purpose, self::PURPOSES, true)) {
            return false;
        }

        $code = $gateway instanceof LogSmsGateway
            ? LogSmsGateway::FIXED_CODE
            : str_pad((string)random_int(0, 999999), 6, '0', STR_PAD_LEFT);

        $this->db->table('otp_codes')
            ->where('phone', $phone)
            ->where('purpose', $purpose)
            ->where('consumed_at', null)
            ->update(['consumed_at' => date('Y-m-d H:i:s')]);
        $this->db->table('otp_codes')->insert([
            'phone'      => $phone,
            'purpose'    => $purpose,
            'code_hash'  => hash('sha256', $phone . '|' . $purpose . '|' . $code),
            'user_id'    => $userId,
            'expires_at' => date('Y-m-d H:i:s', time() + self::TTL_SECONDS),
        ]);

        $sender = $this->config('sms_sender', 'Tohobil');
        $ok = $gateway->send($phone, "{$sender} code: {$code}. It expires in 10 minutes. Never share it.");
        if ($this->db->tableExists('sms_log')) {
            $this->db->table('sms_log')->insert([
                'phone'       => $phone,
                'purpose'     => $purpose,
                'masked_body' => "{$sender} code: ******",
                'status'      => $ok ? 'sent' : 'failed',
            ]);
        }

        return $ok;
    }

    /** Checks a code and marks it used. Wrong guesses count toward a limit. */
    public function verify(string $phone, string $purpose, string $code): bool
    {
        $row = $this->db->table('otp_codes')
            ->where('phone', $phone)
            ->where('purpose', $purpose)
            ->where('consumed_at', null)
            ->where('expires_at >', date('Y-m-d H:i:s'))
            ->orderBy('id', 'DESC')
            ->get()
            ->getRowArray();
        if (!$row || (int)$row['attempts'] >= self::MAX_ATTEMPTS) {
            return false;
        }

        $expected = hash('sha256', $phone . '|' . $purpose . '|' . $code);
        if (!hash_equals($row['code_hash'], $expected)) {
            $this->db->table('otp_codes')->where('id', $row['id'])->set('attempts', 'attempts + 1', false)->update();
            return false;
        }

        $this->db->table('otp_codes')->where('id', $row['id'])->update(['consumed_at' => date('Y-m-d H:i:s')]);

        return true;
    }

    private function config(string $key, string $fallback = ''): string
    {
        $row = $this->db->table('app_config')->select('config_value')->where('config_key', $key)->get()->getRowArray();

        return (string)($row['config_value'] ?? $fallback);
    }
}
