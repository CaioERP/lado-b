export type FakeFetchRespond =
  | {
      status?: number;
      json?: unknown;
    }
  | 'timeout'
  | 'network-error';

export interface FakeFetchRoute {
  match: RegExp;
  respond: FakeFetchRespond;
}

export interface FakeFetchCall {
  url: string;
  init?: RequestInit;
}

export type FakeFetch = typeof fetch & {
  calls: FakeFetchCall[];
};

function resolveRequestUrl(input: RequestInfo | URL): string {
  if (typeof input === 'string') {
    return input;
  }
  if (input instanceof URL) {
    return input.toString();
  }
  return input.url;
}

export function createFakeFetch(routes: ReadonlyArray<FakeFetchRoute>): FakeFetch {
  const calls: FakeFetchCall[] = [];

  const impl = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const url = resolveRequestUrl(input);
    calls.push(init === undefined ? { url } : { url, init });

    const route = routes.find((candidate) => {
      candidate.match.lastIndex = 0;
      return candidate.match.test(url);
    });

    if (!route) {
      throw new Error(`fake fetch: no route for ${url}`);
    }

    if (route.respond === 'timeout') {
      const timeoutError = new Error('The operation was aborted due to timeout');
      timeoutError.name = 'TimeoutError';
      throw timeoutError;
    }

    if (route.respond === 'network-error') {
      throw new TypeError('fetch failed');
    }

    const status = route.respond.status ?? 200;
    const body = route.respond.json === undefined ? null : JSON.stringify(route.respond.json);
    return new Response(body, {
      status,
      headers: { 'Content-Type': 'application/json' },
    });
  };

  return Object.assign(impl as typeof fetch, { calls });
}
