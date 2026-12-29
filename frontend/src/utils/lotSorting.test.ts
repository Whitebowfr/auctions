import { parseLotNumber, sortLotsByNumber } from './lotSorting.ts';

describe('parseLotNumber', () => {
  it('reads plain numbers and French suffixes', () => {
    expect(parseLotNumber('9')).toEqual({ base: 9, suffixOrder: 0 });
    expect(parseLotNumber('9bis')).toEqual({ base: 9, suffixOrder: 1 });
    expect(parseLotNumber('9TER')).toEqual({ base: 9, suffixOrder: 2 });
    expect(parseLotNumber('9quater')).toEqual({ base: 9, suffixOrder: 3 });
  });

  it('falls back to the given value for missing numbers', () => {
    expect(parseLotNumber(null, 12)).toEqual({ base: 12, suffixOrder: 0 });
  });

  it('treats junk as 0', () => {
    expect(parseLotNumber('abc')).toEqual({ base: 0, suffixOrder: 0 });
  });
});

describe('sortLotsByNumber', () => {
  it('sorts suffixed numbers right after their plain number', () => {
    const lots = [
      { id: 1, number: '10' },
      { id: 2, number: '9quater' },
      { id: 3, number: '9' },
      { id: 4, number: '9bis' },
      { id: 5, number: '9ter' },
    ];
    expect(sortLotsByNumber(lots).map(l => l.number)).toEqual(['9', '9bis', '9ter', '9quater', '10']);
  });

  it('does not mutate the input', () => {
    const lots = [{ id: 2, number: '2' }, { id: 1, number: '1' }];
    sortLotsByNumber(lots);
    expect(lots.map(l => l.id)).toEqual([2, 1]);
  });
});