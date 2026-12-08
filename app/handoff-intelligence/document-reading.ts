export type ReadingProgress = {
  message: string;
  percent?: number;
};

export type DocumentTextSection = {
  pageNumber?: number;
  text: string;
  method: "Selectable text" | "OCR";
  notice?: string;
};
