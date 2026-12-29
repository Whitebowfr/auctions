/**
 * Type augmentation for jspdf-autotable v5.
 *
 * The bundled dist/index.d.ts of jspdf-autotable does not ship the jsPDF
 * module augmentation, so the prototype methods added at runtime by
 * applyPlugin() (doc.autoTable) and the doc.lastAutoTable state are declared
 * here explicitly.
 */
import type { UserOptions } from 'jspdf-autotable';

declare module 'jspdf' {
  interface jsPDF {
    autoTable: (options: UserOptions) => jsPDF;
    lastAutoTable: { finalY: number };
  }
}
