/** Reject when work does not settle. The underlying call is not cancelled. */
export function withDeadline<T>(work: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      const seconds = Math.max(1, Math.round(ms / 1000));
      reject(new Error(`${label} timed out after ${seconds} ${seconds === 1 ? "second" : "seconds"}.`));
    }, ms);
    work.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (err: unknown) => {
        clearTimeout(timer);
        reject(err);
      },
    );
  });
}
