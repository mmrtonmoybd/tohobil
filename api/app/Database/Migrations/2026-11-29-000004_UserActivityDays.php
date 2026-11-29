<?php

namespace App\Database\Migrations;

use CodeIgniter\Database\Migration;

/** One row per person per day they used the app, for retention cohorts. */
class UserActivityDays extends Migration
{
    public function up()
    {
        $this->db->query(
            "CREATE TABLE IF NOT EXISTS user_activity_days (
                user_id BIGINT UNSIGNED NOT NULL,
                day DATE NOT NULL,
                PRIMARY KEY (user_id, day),
                INDEX idx_activity_day (day),
                CONSTRAINT fk_activity_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4"
        );
        // Seed from what we know: the sign-up day and the last day seen.
        $this->db->query("INSERT IGNORE INTO user_activity_days (user_id, day) SELECT id, DATE(created_at) FROM users");
        $this->db->query("INSERT IGNORE INTO user_activity_days (user_id, day) SELECT id, DATE(last_seen_at) FROM users WHERE last_seen_at IS NOT NULL");
    }

    public function down()
    {
        $this->db->query('DROP TABLE IF EXISTS user_activity_days');
    }
}
