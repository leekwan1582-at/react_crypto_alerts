-- 019_add_strategy_chat.sql
-- Multi-turn Strategy AI Chatbot persistence (conversations & messages).

CREATE TABLE IF NOT EXISTS strategy_conversations (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    user_id INT UNSIGNED NOT NULL,
    title VARCHAR(150) NOT NULL DEFAULT 'New Strategy Chat',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_strategy_conv_user (user_id, updated_at DESC),
    CONSTRAINT fk_strategy_conv_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS strategy_messages (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    conversation_id INT UNSIGNED NOT NULL,
    role ENUM('user', 'assistant') NOT NULL,
    content LONGTEXT NOT NULL,
    model VARCHAR(100) DEFAULT NULL,
    provider VARCHAR(50) DEFAULT NULL,
    timings_json TEXT DEFAULT NULL,
    trace_json LONGTEXT DEFAULT NULL,
    draft_strategy_json LONGTEXT DEFAULT NULL,
    draft_alert_json TEXT DEFAULT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_strategy_msg_conv (conversation_id, id ASC),
    CONSTRAINT fk_strategy_msg_conv FOREIGN KEY (conversation_id) REFERENCES strategy_conversations(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
