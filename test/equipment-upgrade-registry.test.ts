import assert from 'node:assert/strict';
import { test } from 'node:test';
import { validateParameter } from '../src/api/core/helpers';
import { authOperationDefinitions } from '../src/api/domains/auth/operations';

for (const key of ['post_robot_business_operation', 'post_v2_robot_business_operation'] as const) {
  test(key + ' accepts equipment upgrade and rejects unknown operations', () => {
    const { schema, name } = authOperationDefinitions[key].pathParams[0];
    assert.doesNotThrow(() => validateParameter('equipment.upgrade', schema, name, 'upgrade-test'));
    assert.doesNotThrow(() => validateParameter('equipment.refine', schema, name, 'upgrade-test'));
    assert.throws(() => validateParameter('equipment.unknown', schema, name, 'upgrade-test'), /Invalid parameter operation/);
  });
}
