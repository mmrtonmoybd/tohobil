<?php

namespace App\Database\Migrations;

use CodeIgniter\Database\Migration;

/**
 * One revision counter for all users, so a shared book's rows sort on the
 * same scale as the reader's own. It starts above every per-user counter,
 * which keeps existing client cursors valid.
 */
class GlobalSyncRevision extends Migration
{
    public function up()
    {
        $this->db->query(
            "CREATE TABLE IF NOT EXISTS sync_revision_counter (
                id TINYINT UNSIGNED PRIMARY KEY,
                current_rev BIGINT UNSIGNED NOT NULL DEFAULT 0
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4"
        );
        $this->db->query(
            "INSERT IGNORE INTO sync_revision_counter (id, current_rev)
             SELECT 1, COALESCE(MAX(current_rev), 0) FROM user_sync_revisions"
        );
    }

    public function down()
    {
        $this->db->query('DROP TABLE IF EXISTS sync_revision_counter');
    }
}
