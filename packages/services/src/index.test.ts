// Smoke test for the @helpdesk/services skeleton (INFRA-03): the package exports every file under src
// by subpath pattern, so later stories add use cases without editing package.json, and its internal
// dependencies are the ones the dependency table allows. The use cases themselves arrive with TEN-02.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const manifest = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as {
  exports: Record<string, string>;
  imports: Record<string, string>;
  dependencies: Record<string, string>;
};

describe('@INFRA-03 services workspace', () => {
  it('@unit exports every file under src by subpath pattern', () => {
    expect(manifest.exports).toEqual({ './*': './src/*.ts' });
    expect(manifest.imports['#src/*']).toBe('./src/*.ts');
  });

  it('@unit depends on the workspaces the dependency table lets it import, and no others', () => {
    const internal = Object.keys(manifest.dependencies)
      .filter((name) => name.startsWith('@helpdesk/'))
      .sort();

    expect(internal).toEqual(
      [
        '@helpdesk/ai',
        '@helpdesk/api-spec',
        '@helpdesk/db',
        '@helpdesk/domain',
        '@helpdesk/email',
        '@helpdesk/realtime',
        '@helpdesk/rules',
      ].sort(),
    );
  });
});
