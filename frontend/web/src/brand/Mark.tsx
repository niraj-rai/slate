/** The product's mark, where the editor shows it (top bar, welcome). An edition swaps this file. */
import { SlateMark } from '../ui/Logo';

export function BrandMark({ size }: { size?: number }) {
  return <SlateMark size={size} />;
}
