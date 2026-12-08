-- 018_add_whitelisted_indicators.sql
-- Admin-managed global indicator whitelist for CUSTOM_RULE_DSL & AI Strategy Agent.

CREATE TABLE IF NOT EXISTS whitelisted_indicators (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    dsl_token VARCHAR(50) NOT NULL UNIQUE,
    name VARCHAR(100) NOT NULL,
    description VARCHAR(255) DEFAULT NULL,
    formula_code LONGTEXT NOT NULL,
    default_params_json TEXT NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_by INT UNSIGNED NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_whitelisted_indicators_active (is_active, dsl_token),
    CONSTRAINT fk_whitelisted_indicators_user FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
