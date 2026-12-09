-- 020_add_indicator_engine.sql
-- Adds `engine` ('talib' | 'sandbox') to `whitelisted_indicators` and allows
-- `formula_code` to be NULL when `engine = 'talib'`.

ALTER TABLE whitelisted_indicators
    ADD COLUMN IF NOT EXISTS engine ENUM('talib', 'sandbox') NOT NULL DEFAULT 'sandbox' AFTER description,
    MODIFY COLUMN formula_code LONGTEXT NULL;
