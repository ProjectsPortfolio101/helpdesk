-- Lint fixture (ARCH-01c). Text only, never applied.
-- Validates a constraint on an existing tenant table without the template.
SET LOCAL row_security = off;
ALTER TABLE webhook_delivery VALIDATE CONSTRAINT webhook_delivery_attempt_check;
