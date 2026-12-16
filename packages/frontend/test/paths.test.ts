import assert from 'node:assert/strict';
import { test } from 'node:test';
import { homePath, shortPath } from '../src/lib/utils/paths.ts';

test('homePath shows home directories as ~', () => {
  assert.equal(homePath('/home/chan/repo/app'), '~/repo/app');
  assert.equal(homePath('/Users/kim/code'), '~/code');
  assert.equal(homePath('/root'), '~');
  assert.equal(homePath('/home/chan'), '~');
  assert.equal(homePath('/rootfs/x'), '/rootfs/x');
  assert.equal(homePath('/srv/home/chan'), '/srv/home/chan');
  assert.equal(shortPath('/home/chan/app'), '~/app');
});
