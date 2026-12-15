function series(seats, count) {
  if (
    ![11, 21, 31].includes(count) ||
    seats.length < 2 ||
    seats.length > 4 ||
    new Set(seats).size !== seats.length ||
    seats.some((i) => ![0, 1, 2, 3].includes(i))
  )
    throw Error("无效赛制或席位");
  const wins = [0, 0, 0, 0];
  let played = 0;
  return {
    count,
    wins,
    get round() {
      return Math.min(played + 1, count);
    },
    get finished() {
      return played === count;
    },
    get leaders() {
      const best = Math.max(...wins);
      return seats.filter((i) => wins[i] === best);
    },
    end(id) {
      if (played === count || (id !== null && !seats.includes(id))) throw Error("无效赛果");
      if (id !== null) wins[id]++;
      played++;
    },
  };
}
if (typeof module !== "undefined") module.exports = { series };
