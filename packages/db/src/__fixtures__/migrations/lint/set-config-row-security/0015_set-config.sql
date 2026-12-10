-- Lint fixture (ARCH-01c). Text only, never applied.
-- row_security set through a function after the guard: the guard is lifted without the word SET.
SET LOCAL row_security = off;
SELECT set_config('row_security', 'on', true);
