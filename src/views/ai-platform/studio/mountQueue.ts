// Serialize teardown and mount because the separately built runtime has one active host bridge.
let pending: Promise<unknown> = Promise.resolve()
export function inMountOrder<T>(fn: () => T | Promise<T>): Promise<T> {
  const result = pending.then(fn, fn)
  pending = result.catch(() => undefined)
  return result
}
