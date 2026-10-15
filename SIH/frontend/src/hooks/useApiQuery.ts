import { useQuery } from "@tanstack/react-query";
import { useAppSettings } from "@/hooks/useAppSettings";
import { toErrorMessage } from "@/services/api";

/** Thin wrapper so every screen gets consistent loading / error / empty handling. */
export function useApiQuery<T>(
  key: unknown[],
  fn: () => Promise<T>,
  enabled = true,
  refetchInterval?: number,
  preservePreviousData = false,
) {
  const settings = useAppSettings();
  const query = useQuery<T>({
    queryKey: key,
    queryFn: fn,
    enabled,
    refetchInterval: refetchInterval ?? settings.refreshSeconds * 1000,
    placeholderData: preservePreviousData ? (previousData) => previousData : undefined,
    retry: false,
    refetchOnWindowFocus: false,
  });

  return {
    ...query,
    errorMessage: query.error ? toErrorMessage(query.error) : null,
  };
}
