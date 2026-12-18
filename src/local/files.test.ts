import { afterEach, describe, expect, it, vi } from 'vitest';
import { downloadFile } from './files';

describe('download helper', () => {
  afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

  it('keeps the object URL alive for at least a second after the click', () => {
    vi.useFakeTimers();
    const create = vi.fn<() => string>(() => 'blob:local/1');
    const revoke = vi.fn<(url: string) => void>();
    Object.assign(URL, { createObjectURL: create, revokeObjectURL: revoke });
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    downloadFile('workspace.json', '{}', 'application/json');
    expect(create).toHaveBeenCalledOnce();
    vi.advanceTimersByTime(999);
    expect(revoke).not.toHaveBeenCalled();
    vi.runAllTimers();
    expect(revoke).toHaveBeenCalledWith('blob:local/1');
  });
});
