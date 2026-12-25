import { requestBackend, writeContext } from './client';
import type { BackendRequestContext } from './context';

export type SoulArtifactGradeUpgradeResponse = {
  artifact: { id: number; artifactId: number; name: string; gradeId: number; level: number };
  consumed: number;
  previousGrade: number;
  newGrade: number;
  previousGradeName: string;
  newGradeName: string;
};

export type SoulArtifactGradeSynthesisConsumption = {
  gradeId: number;
  gradeName: string;
  quantity: number;
};

export type SoulArtifactGradeSynthesisStep = {
  fromGradeId: number;
  fromGradeName: string;
  toGradeId: number;
  toGradeName: string;
  quantity: number;
};

export type SoulArtifactGradeSynthesisPreview = {
  mode: 'synthesis-preview';
  instanceId: number;
  name: string;
  previousGrade: number;
  previousGradeName: string;
  newGrade: number;
  newGradeName: string;
  requiredQuantity: number;
  availableQuantity: number;
  missingQuantity: number;
  synthesizedQuantity: number;
  totalQuantity: number;
  consumed: SoulArtifactGradeSynthesisConsumption[];
  steps: SoulArtifactGradeSynthesisStep[];
  reference: string;
  expiresAt: number;
};

function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('本命物升品接口响应不完整');
  }

  return value as Record<string, unknown>;
}

function integer(value: unknown, field: string, allowZero = false): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || (!allowZero && value <= 0)) {
    throw new Error(`本命物升品接口字段无效: ${field}`);
  }

  return value;
}

export async function upgradeBackendSoulArtifactGrade(
  bid: string | undefined,
  uid: number,
  artifactId: number | undefined,
  request?: BackendRequestContext
): Promise<SoulArtifactGradeUpgradeResponse> {
  if (!bid) {
    throw new Error('缺少平台身份');
  }

  return parseSoulArtifactGradeUpgrade(
    await requestBackend(bid, 'post_players_id_soul_artifacts_grade_upgrade', {
      path: { id: uid },
      body: artifactId === undefined ? {} : { artifactId },
      ...writeContext(request)
    })
  );
}

export function parseSoulArtifactGradeUpgrade(value: unknown): SoulArtifactGradeUpgradeResponse {
  const data = record(value);
  const artifact = record(data.artifact);

  if (typeof artifact.name !== 'string') {
    throw new Error('本命物升品接口字段无效: artifact.name');
  }
  if (typeof data.previousGradeName !== 'string' || !data.previousGradeName || typeof data.newGradeName !== 'string' || !data.newGradeName) {
    throw new Error('本命物升品接口字段无效: gradeName');
  }

  return {
    artifact: {
      id: integer(artifact.id, 'artifact.id'),
      artifactId: integer(artifact.artifactId, 'artifact.artifactId'),
      name: artifact.name,
      gradeId: integer(artifact.gradeId, 'artifact.gradeId'),
      level: integer(artifact.level, 'artifact.level', true)
    },
    consumed: integer(data.consumed, 'consumed'),
    previousGrade: integer(data.previousGrade, 'previousGrade'),
    newGrade: integer(data.newGrade, 'newGrade'),
    previousGradeName: data.previousGradeName,
    newGradeName: data.newGradeName
  };
}

function nonNegativeInteger(value: unknown, field: string): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) {
    throw new Error(`本命物合成升品接口字段无效: ${field}`);
  }

  return value;
}

function list(value: unknown, field: string): unknown[] {
  if (!Array.isArray(value)) {
    throw new Error(`本命物合成升品接口字段无效: ${field}`);
  }

  return value;
}

/** Parse the server-calculated preview. The bot never derives these counts itself. */
export function parseSoulArtifactGradeSynthesisPreview(value: unknown): SoulArtifactGradeSynthesisPreview {
  const data = record(value);

  if (data.mode !== 'synthesis-preview') {
    throw new Error('本命物合成升品预览无效');
  }
  if (
    typeof data.name !== 'string' ||
    !data.name ||
    typeof data.previousGradeName !== 'string' ||
    !data.previousGradeName ||
    typeof data.newGradeName !== 'string' ||
    !data.newGradeName
  ) {
    throw new Error('本命物合成升品接口字段无效: gradeName');
  }
  if (typeof data.reference !== 'string' || !data.reference) {
    throw new Error('本命物合成升品接口字段无效: reference');
  }
  const consumed = list(data.consumed, 'consumed').map((item, index) => {
    const row = record(item);

    if (typeof row.gradeName !== 'string' || !row.gradeName) {
      throw new Error('本命物合成升品接口字段无效: consumed.gradeName');
    }

    return {
      gradeId: integer(row.gradeId, `consumed[${index}].gradeId`),
      gradeName: row.gradeName,
      quantity: integer(row.quantity, `consumed[${index}].quantity`)
    };
  });
  const steps = list(data.steps, 'steps').map((item, index) => {
    const row = record(item);

    if (typeof row.fromGradeName !== 'string' || !row.fromGradeName || typeof row.toGradeName !== 'string' || !row.toGradeName) {
      throw new Error('本命物合成升品接口字段无效: steps.gradeName');
    }

    return {
      fromGradeId: integer(row.fromGradeId, `steps[${index}].fromGradeId`),
      fromGradeName: row.fromGradeName,
      toGradeId: integer(row.toGradeId, `steps[${index}].toGradeId`),
      toGradeName: row.toGradeName,
      quantity: integer(row.quantity, `steps[${index}].quantity`)
    };
  });

  return {
    mode: 'synthesis-preview',
    instanceId: integer(data.instanceId, 'instanceId'),
    name: data.name,
    previousGrade: integer(data.previousGrade, 'previousGrade'),
    previousGradeName: data.previousGradeName,
    newGrade: integer(data.newGrade, 'newGrade'),
    newGradeName: data.newGradeName,
    requiredQuantity: integer(data.requiredQuantity, 'requiredQuantity'),
    availableQuantity: nonNegativeInteger(data.availableQuantity, 'availableQuantity'),
    missingQuantity: integer(data.missingQuantity, 'missingQuantity'),
    synthesizedQuantity: integer(data.synthesizedQuantity, 'synthesizedQuantity'),
    totalQuantity: integer(data.totalQuantity, 'totalQuantity'),
    consumed,
    steps,
    reference: data.reference,
    expiresAt: integer(data.expiresAt, 'expiresAt')
  };
}
