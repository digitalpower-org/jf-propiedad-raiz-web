import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';

describe('firestore.indexes.json', () => {
  const configPath = resolve(__dirname, '../../../../../firestore.indexes.json');
  const config: unknown = JSON.parse(readFileSync(configPath, 'utf8'));
  const { fieldOverrides } = z
    .object({
      fieldOverrides: z.array(
        z.object({
          collectionGroup: z.string(),
          fieldPath: z.string(),
          ttl: z.unknown().optional(),
          indexes: z.unknown().optional(),
        }),
      ),
    })
    .parse(config);

  it.each(['properties', 'rate_limits', 'consignment_email_notifications'])(
    'declara un único override de expiresAt con TTL y sin índices para %s',
    (collectionGroup) => {
      const overrides = fieldOverrides.filter(
        (field) => field.collectionGroup === collectionGroup && field.fieldPath === 'expiresAt',
      );

      expect(overrides).toStrictEqual([
        { collectionGroup, fieldPath: 'expiresAt', ttl: true, indexes: [] },
      ]);
    },
  );
});
