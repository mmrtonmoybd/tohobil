<?php

namespace App\Database\Migrations;

use CodeIgniter\Database\Migration;

class SupportScreenshot extends Migration
{
    public function up()
    {
        if (!$this->db->fieldExists('screenshot_path', 'support_tickets')) {
            $this->db->query('ALTER TABLE support_tickets ADD COLUMN screenshot_path VARCHAR(255) NULL AFTER message');
        }
    }

    public function down()
    {
        if ($this->db->fieldExists('screenshot_path', 'support_tickets')) {
            $this->db->query('ALTER TABLE support_tickets DROP COLUMN screenshot_path');
        }
    }
}
