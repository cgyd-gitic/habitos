export type SupplementMoment = 'desayuno' | 'pre_entreno' | 'post_entreno' | 'comida' | 'cena' | 'dormir';
export interface Supplement { id: string; name: string; dose: string; moment: SupplementMoment; active: boolean }
