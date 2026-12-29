export const open: (dictionary: ArrayBuffer, keys: string) => number;
export const attach: (number: number, table: number, file: ArrayBuffer) => void;
export const close: (number: number) => void;
export const ask: (number: number, question: number, text: string) => string;
