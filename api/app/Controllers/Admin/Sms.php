<?php

namespace App\Controllers\Admin;

class Sms extends AdminApiController
{
    public function index()
    {
        $db = db_connect();
        $rows = $db->tableExists('sms_log')
            ? $db->table('sms_log')->orderBy('id', 'DESC')->limit(100)->get()->getResultArray()
            : [];
        $today = $db->tableExists('sms_log')
            ? (int)$db->table('sms_log')->where('created_at >=', date('Y-m-d 00:00:00'))->countAllResults()
            : 0;
        $config = [];
        foreach ($db->table('app_config')->whereIn('config_key', ['sms_enabled', 'sms_driver', 'sms_sender'])->get()->getResultArray() as $row) {
            $config[$row['config_key']] = $row['config_value'];
        }
        $driver = $config['sms_driver'] ?? 'log';
        return $this->ok([
            'enabled' => ($config['sms_enabled'] ?? 'false') === 'true',
            'active' => \App\Services\SmsOtp::enabled($db),
            'driver' => $driver,
            'drivers' => [
                ['value' => 'log', 'label' => 'Log only (development, code 123456)', 'available' => ENVIRONMENT !== 'production'],
            ],
            'environment' => ENVIRONMENT,
            'sender' => $config['sms_sender'] ?? 'Tohobil',
            'sent_today' => $today,
            'log' => $rows,
        ]);
    }

    /** Turns the whole text-message system on or off. Off by default. */
    public function settings()
    {
        $input = $this->input();
        $db = db_connect();
        $changes = [];
        if (array_key_exists('enabled', $input)) {
            $changes['sms_enabled'] = filter_var($input['enabled'], FILTER_VALIDATE_BOOL) ? 'true' : 'false';
        }
        if (isset($input['driver'])) {
            if (!in_array($input['driver'], ['log'], true)) {
                return $this->fail('VALIDATION_ERROR', 'Unknown SMS driver', 422);
            }
            $changes['sms_driver'] = $input['driver'];
        }
        if (isset($input['sender'])) {
            $changes['sms_sender'] = mb_substr(trim((string)$input['sender']), 0, 11) ?: 'Tohobil';
        }
        foreach ($changes as $key => $value) {
            $db->table('app_config')->replace(['config_key' => $key, 'config_value' => $value, 'updated_at' => date('Y-m-d H:i:s')]);
        }
        $this->audit('sms_settings_updated', 'app_config', $changes);

        return $this->ok(['status' => 'ok', 'active' => \App\Services\SmsOtp::enabled($db)]);
    }

    public function test()
    {
        $input = $this->input();
        $phone = preg_replace('/\s+/', '', (string)($input['phone'] ?? '')) ?? '';
        if (!preg_match('/^\+[1-9]\d{7,14}$/', $phone)) {
            return $this->fail('VALIDATION_ERROR', 'Use an E.164 phone number', 422);
        }
        $otp = new \App\Services\SmsOtp(db_connect());
        if ($otp->gateway() === null) {
            return $this->fail('SMS_NOT_CONFIGURED', 'Turn on the SMS system with a driver that can run here first', 409);
        }
        $ok = $otp->send($phone, 'verify');
        $this->audit('sms_test_sent', $phone);
        return $this->ok(['status' => $ok ? 'sent' : 'failed', 'message' => $ok ? 'Test code sent' : 'The driver could not send the message']);
    }
}
