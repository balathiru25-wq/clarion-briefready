/** Nobody waits for good when Firebase does not answer. The work itself cannot be stopped, so its result may still arrive later. */
export const inTime = <T,>(work: Promise<T>, ms: number) => new Promise<T>((resolve, reject) => {
  const timer = setTimeout(() => reject({ code: "auth/timeout" }), ms);
  work.then(resolve, reject).finally(() => clearTimeout(timer));
});
export const SLOW_ANSWER = 15_000;
