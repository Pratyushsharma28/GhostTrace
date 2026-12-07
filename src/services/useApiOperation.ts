import { useEffect, useState } from 'react';
import { AsyncOperationKey, AsyncRequestState } from '../types/api';
import { apiOperationTracker } from './apiClient';

/**
 * React hook subscribing to centralized API operation loading, error, and timestamp state.
 */
export function useApiOperation<T = unknown>(
  key: AsyncOperationKey
): AsyncRequestState<T> & { isLoading: boolean; isError: boolean } {
  const [state, setState] = useState<AsyncRequestState<T>>(() =>
    apiOperationTracker.getState<T>(key)
  );

  useEffect(() => {
    setState(apiOperationTracker.getState<T>(key));
    return apiOperationTracker.subscribe(() => {
      setState(apiOperationTracker.getState<T>(key));
    });
  }, [key]);

  return {
    ...state,
    isLoading: state.status === 'loading',
    isError: state.status === 'error',
  };
}
