-- Lint fixture (ARCH-01c). Text only, never applied.
-- Validates a constraint on an existing tenant table without the template.
ALTER TABLE webhook_delivery VALIDATE CONSTRAINT webhook_delivery_attempt_check;
