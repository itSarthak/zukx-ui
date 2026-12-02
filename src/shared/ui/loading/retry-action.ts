import { toast } from "sonner";

export class RequestTimeoutError extends Error {
  constructor(message = "Request timed out") {
    super(message);
    this.name = "RequestTimeoutError";
  }
}

export function isTimeoutOrDelayStatus(status: number): boolean {
  return status === 408 || status === 504;
}

export function isTimeoutError(error: unknown): boolean {
  return error instanceof RequestTimeoutError;
}

function wait(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(signal.reason ?? new DOMException("Aborted", "AbortError"));
      return;
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    function onAbort() {
      clearTimeout(timer);
      reject(signal?.reason ?? new DOMException("Aborted", "AbortError"));
    }
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

/**
 * Runs `fetch` with a timeout signal so hung requests fail deterministically
 * instead of stalling indefinitely when the backend is unresponsive.
 */
export function fetchWithTimeout(
  input: RequestInfo | URL,
  init: RequestInit = {},
  timeoutMs = 15_000,
): Promise<Response> {
  const externalSignal = init.signal;
  if (externalSignal?.aborted) {
    return Promise.reject(
      externalSignal.reason ?? new DOMException("Aborted", "AbortError"),
    );
  }

  return new Promise<Response>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new RequestTimeoutError());
    }, timeoutMs);

    fetch(input, init).then(
      (response) => {
        clearTimeout(timer);
        resolve(response);
      },
      (error) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}

/**
 * Performs a fetch with timeout and automatic exponential-backoff retries when
 * a request times out (RequestTimeoutError or HTTP 408/504), showing a
 * "Something went wrong" toast before each automatic retry.
 */
export async function fetchWithRetryToast(
  input: RequestInfo | URL,
  init: RequestInit = {},
  {
    timeoutMs = 15_000,
    maxAttempts = 3,
    baseDelayMs = 1_000,
    toastId = "zukx-retry-toast",
  }: {
    timeoutMs?: number;
    maxAttempts?: number;
    baseDelayMs?: number;
    toastId?: string;
  } = {},
): Promise<Response> {
  let attempt = 0;

  while (true) {
    attempt += 1;
    try {
      const response = await fetchWithTimeout(input, init, timeoutMs);
      if (isTimeoutOrDelayStatus(response.status) && attempt < maxAttempts) {
        toast.error("Something went wrong. Trying again automatically…", {
          id: toastId,
        });
        await wait(baseDelayMs * 2 ** (attempt - 1), init.signal ?? undefined);
        continue;
      }
      if (attempt > 1 && response.ok) {
        toast.dismiss(toastId);
      }
      return response;
    } catch (error) {
      if (init.signal?.aborted) throw error;
      if (isTimeoutError(error) && attempt < maxAttempts) {
        toast.error("Something went wrong. Trying again automatically…", {
          id: toastId,
        });
        await wait(baseDelayMs * 2 ** (attempt - 1), init.signal ?? undefined);
        continue;
      }
      throw error;
    }
  }
}
