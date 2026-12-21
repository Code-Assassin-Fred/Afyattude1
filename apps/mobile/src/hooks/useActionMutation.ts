import type { ActionId } from '@afyattude/shared-types';
import { useCallback, useState } from 'react';
import { useOfflineSync } from '../services/app-providers';

export function useActionMutation() {
  const { executeOrQueueAction } = useOfflineSync();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [message, setMessage] = useState('');

  const submit = useCallback(
    async (
      actionId: ActionId,
      payload: Record<string, unknown>,
      afterSubmit?: (response?: unknown) => void | Promise<void>,
    ): Promise<boolean> => {
      setIsSubmitting(true);
      setMessage('');
      try {
        const result = await executeOrQueueAction(actionId, payload);
        await afterSubmit?.(result.response);
        setMessage(
          result.mode === 'queued'
            ? 'Saved securely on this device. It will sync when you are back online.'
            : 'Saved successfully.',
        );
        return true;
      } catch (error) {
        setMessage(error instanceof Error ? error.message : 'Unable to save. Please try again.');
        return false;
      } finally {
        setIsSubmitting(false);
      }
    },
    [executeOrQueueAction],
  );

  return { submit, isSubmitting, message, setMessage };
}
