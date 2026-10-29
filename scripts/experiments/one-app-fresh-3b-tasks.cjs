const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const freeze = require('./one-app-evaluation-fresh-3b.json');

function taskDefinition(id, read) {
  assert.ok(freeze.tasks.includes(id), 'Unknown fresh 3B evaluation task');
  const target = 'src/hooks/useNotifications.ts';
  const original = read(target);
  const positiveControl = original.replace(
    'setState({ loading: false, error, notifications: [] });',
    'setState(prev => ({ ...prev, loading: false, error }));',
  );
  assert.notEqual(positiveControl, original, 'Fresh verifier control did not apply');
  return {
    id, kind: 'fix', target,
    fixturePaths: ['package.json', target, 'src/services/NotificationsApi.ts', 'src/screens/NotificationsScreen.tsx'],
    prompt: 'Fix useNotifications so a failed refresh does not erase notifications already displayed from the last successful load. Keep loading true and the existing notifications while a refresh is pending; on failure, surface the Error and keep those notifications. On a later successful refresh, replace the list and clear the error. An initial load failure should still leave an empty list. Preserve the public API and automatic initial load. Change only src/hooks/useNotifications.ts and return its complete content.',
    positiveControl,
    acceptance: fs.readFileSync(path.join(__dirname, 'notifications-preserve.acceptance.tsx'), 'utf8'),
  };
}

module.exports = { freeze, taskDefinition };
