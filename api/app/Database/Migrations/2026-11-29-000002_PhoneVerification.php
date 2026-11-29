<?php

namespace App\Database\Migrations;

use CodeIgniter\Database\Migration;

class PhoneVerification extends Migration
{
    public function up()
    {
        if (!$this->db->fieldExists('phone_verified_at', 'users')) {
            $this->db->query('ALTER TABLE users ADD COLUMN phone_verified_at DATETIME NULL AFTER phone');
        }
        $this->db->query("INSERT IGNORE INTO app_config (config_key, config_value) VALUES ('sms_enabled', 'false')");
    }

    public function down()
    {
        if ($this->db->fieldExists('phone_verified_at', 'users')) {
            $this->db->query('ALTER TABLE users DROP COLUMN phone_verified_at');
        }
    }
}
