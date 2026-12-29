// Turns the reactions to typing on and off. Loading the system's own part takes a moment, and somebody may
// change their mind meanwhile, so what counts is always the last wish.
export function createInput({ load, send, onError = () => {} }) {
  let wanted = false, stop = null, working = null;

  async function settle() {
    while (wanted !== Boolean(stop)) {
      if (wanted) {
        try {
          const { startInput } = await load();
          if (wanted) stop = startInput(send);
        } catch (error) { wanted = false; onError(error); }
      } else {
        const end = stop;
        stop = null;
        try { end(); } catch (error) { onError(error); }
        send({ type: 'release' }); // the matching "up" events will never arrive
      }
    }
  }
  const want = (on) => {
    wanted = on;
    return (working ??= settle().finally(() => {
      working = null;
      return wanted === Boolean(stop) ? null : want(wanted); // changed again just as we were done
    }));
  };

  return { start: () => want(true), stop: () => want(false), running: () => Boolean(stop) };
}
