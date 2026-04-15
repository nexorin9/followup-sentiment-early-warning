declare module 'segmentit' {
  interface SegmentIt {
    use(text: string): { split(separator: RegExp | string): string[] };
  }
  const segmentit: SegmentIt;
  export = segmentit;
}