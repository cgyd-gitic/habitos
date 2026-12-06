import { render, screen, within } from '@testing-library/react';
import { DndContext } from '@dnd-kit/core';
import { Tray } from './Tray';

test('la bandeja agrupa las etiquetas en el orden en que se planifica la semana', () => {
  render(<DndContext><Tray selected={null} onSelect={() => {}} /></DndContext>);
  const groups = screen.getAllByRole('group');
  expect(groups.map(g => g.getAttribute('aria-label'))).toEqual(['Días especiales', 'Trabajo', 'Entreno', 'Para ti']);
  const names = (i: number) => within(groups[i]).getAllByRole('button').map(b => b.textContent);
  expect(names(0)).toEqual(['Festivo', 'Vacaciones']);
  expect(names(1)).toEqual(['Trabajo', 'Cirugía', 'Clase', 'Congreso']);
  expect(names(2)).toEqual(['CrossFit', 'CF equipo', 'Fuerza', 'Gimnásticos', 'Piscina', 'Entreno libre']);
  expect(names(3)).toEqual(['Tiempo para ti']);
});
