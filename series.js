function series(seats, count) {
  if (
    ![11, 21, 31, 51].includes(count) ||
    seats.length < 2 ||
    seats.length > 4 ||
    new Set(seats).size !== seats.length ||
    seats.some((i) => ![0, 1, 2, 3].includes(i))
  )
    throw Error("无效赛制或席位");
  const wins = [0, 0, 0, 0];
  let played = 0;
  let active = [...seats];
  let overtime = false;

  function computeLeaders(pool) {
    const best = Math.max(...pool.map((i) => wins[i]));
    return pool.filter((i) => wins[i] === best);
  }

  return {
    count,
    wins,
    get round() {
      return played + 1;
    },
    get overtime() {
      return overtime;
    },
    get activeSeats() {
      return [...active];
    },
    seatsForRound() {
      // Cyclically rotate seat order each round to guarantee zero seat-index bias across the series
      const n = active.length;
      const shift = played % n;
      return active.slice(shift).concat(active.slice(0, shift));
    },
    get finished() {
      return played >= count && computeLeaders(active).length === 1;
    },
    get leaders() {
      return computeLeaders(active);
    },
    end(id) {
      if (this.finished || (id !== null && !active.includes(id))) throw Error("无效赛果");
      if (id !== null) wins[id]++;
      played++;
      if (played >= count) {
        const top = computeLeaders(active);
        if (top.length > 1) {
          overtime = true;
          active = top;
        }
      }
    },
  };
}
if (typeof module !== "undefined") module.exports = { series };
