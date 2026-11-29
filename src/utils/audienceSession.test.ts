import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ALL_TAB_METADATA, AUDIENCE_PROFILES, getSecondaryTabsForAudience, isAudienceRole, readSavedAudience } from './audienceSession.ts';

test('the removed police view is not a role any more, so an old saved value falls back to citizen', () => {
  assert.equal(isAudienceRole('police'), false);
  assert.equal(isAudienceRole('citizen'), true);
  assert.equal(isAudienceRole('fire_command'), true);
  assert.deepEqual(Object.keys(AUDIENCE_PROFILES).sort(), ['citizen', 'fire_command']);
  // No window in the test runner → the default role.
  assert.equal(readSavedAudience(), 'citizen');
});

test('no menu lists a police tab', () => {
  assert.equal('police' in ALL_TAB_METADATA, false);
  for (const role of ['citizen', 'fire_command'] as const) {
    assert.equal((getSecondaryTabsForAudience(role) as string[]).includes('police'), false);
    assert.equal((AUDIENCE_PROFILES[role].mainTabs as string[]).includes('police'), false);
  }
});
