export function generateYearList(startYear = 2020) {
  const currentYear = new Date().getFullYear();
  const arr = [];
  for (let y = startYear; y <= currentYear; y++) {
    arr.push(y);
  }
  return arr;
}

export function generateMonthList() {
  return Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, "0"));
}
