/**
 * Bebidas con cantidades aproximadas. Las bebidas sin alcohol cuentan para la hidratación: el café en dosis
 * habituales hidrata casi como el agua (Killer et al., PLoS One 2014; Maughan et al., AJCN 2016). El alcohol no cuenta.
 * Cafeína orientativa por ración; máximo diario recomendado 400 mg (EFSA 2015).
 */
export interface Drink { id: string; label: string; ml: number; caffeineMg: number; hydrates: boolean }

export const DRINKS: Drink[] = [
  { id: 'agua', label: 'Agua', ml: 250, caffeineMg: 0, hydrates: true },
  { id: 'cafe', label: 'Café', ml: 100, caffeineMg: 80, hydrates: true },
  { id: 'cafe_leche', label: 'Café con leche sin lactosa', ml: 200, caffeineMg: 80, hydrates: true },
  { id: 'descafeinado', label: 'Descafeinado', ml: 150, caffeineMg: 3, hydrates: true },
  { id: 'te', label: 'Té', ml: 250, caffeineMg: 40, hydrates: true },
  { id: 'infusion', label: 'Infusión', ml: 250, caffeineMg: 0, hydrates: true },
  { id: 'batido', label: 'Batido post-entreno', ml: 400, caffeineMg: 0, hydrates: true },
  { id: 'isotonica', label: 'Bebida isotónica', ml: 500, caffeineMg: 0, hydrates: true },
  { id: 'refresco', label: 'Refresco de cola', ml: 330, caffeineMg: 35, hydrates: true },
  { id: 'energetica', label: 'Bebida energética', ml: 250, caffeineMg: 80, hydrates: true },
  { id: 'cerveza_sin', label: 'Cerveza sin alcohol', ml: 330, caffeineMg: 0, hydrates: true },
  { id: 'cerveza', label: 'Cerveza', ml: 330, caffeineMg: 0, hydrates: false },
  { id: 'vino', label: 'Copa de vino', ml: 150, caffeineMg: 0, hydrates: false },
];

export const CAFFEINE_MAX_MG = 400;
export const CAFFEINE_CUTOFF = '14:00';

export const drinkById = (id: string): Drink | undefined => DRINKS.find(d => d.id === id);

/** Mililitros que cuentan para el objetivo de agua (las bebidas desconocidas, como agua). */
export const hydrationMl = (id: string, ml: number): number => (drinkById(id)?.hydrates ?? true ? ml : 0);
