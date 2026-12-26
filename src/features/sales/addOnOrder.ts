/**
 * Add-Ons on a receipt (Release 7): the server keeps them after the other lines; people read each under its service, as
 * "+ Long Hair" (tax/receiptBenefits lineName). A sale without add-ons keeps its order. Pure; tested.
 */
type Line = { id?: string; option_of?: string | null };

export function addOnsUnderServices<L extends Line>(lines: L[]): L[] {
  if (!lines.some((l) => l.option_of)) return lines;
  const own = (id: string | undefined) => (id ? lines.filter((l) => l.option_of === id) : []);
  const ordered = lines.filter((l) => !l.option_of).flatMap((l) => [l, ...own(l.id)]);
  // One whose service is not here (never, on a whole sale) stays at the end.
  return [...ordered, ...lines.filter((l) => !ordered.includes(l))];
}

/** The sale with its lines in that order. */
export const withAddOnOrder = <S extends { sale_lines: Line[] }>(sale: S): S => ({ ...sale, sale_lines: addOnsUnderServices(sale.sale_lines) });
