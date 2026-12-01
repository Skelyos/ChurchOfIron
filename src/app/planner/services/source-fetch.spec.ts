import { fetchSource } from './source-fetch';

describe('fetchSource', () => {
  it('revalidates cached responses and propagates request timeouts', async () => {
    const controller = new AbortController();
    spyOn(AbortSignal, 'timeout').and.returnValue(controller.signal);
    const fetchSpy = spyOn(window, 'fetch').and.callFake((_url, init) => new Promise((_resolve, reject) => {
      init?.signal?.addEventListener('abort', () => reject(init.signal?.reason));
    }));

    const request = fetchSource('https://example.test/data');
    expect(fetchSpy).toHaveBeenCalledWith('https://example.test/data', {
      cache: 'no-cache', signal: controller.signal,
    });
    controller.abort(new Error('Timed out'));
    await expectAsync(request).toBeRejectedWithError('Timed out');
  });
});
