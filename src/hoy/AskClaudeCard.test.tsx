import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AskClaudeCard } from './AskClaudeCard';

describe('AskClaudeCard', () => {
  it('envía la pregunta y muestra la respuesta', async () => {
    const ask = vi.fn().mockResolvedValue('Duerme 7 h y bebe agua.');
    render(<AskClaudeCard ask={ask} />);
    await userEvent.type(screen.getByLabelText('Pregunta a Claude'), '¿Cómo voy?');
    await userEvent.click(screen.getByRole('button', { name: 'Preguntar' }));
    expect(ask).toHaveBeenCalledWith('¿Cómo voy?');
    expect(await screen.findByText('Duerme 7 h y bebe agua.')).toBeInTheDocument();
  });
  it('no deja enviar una pregunta vacía', () => {
    render(<AskClaudeCard ask={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Preguntar' })).toBeDisabled();
  });
  it('muestra el error si falla', async () => {
    const ask = vi.fn().mockRejectedValue(new Error('Falta el secreto'));
    render(<AskClaudeCard ask={ask} />);
    await userEvent.type(screen.getByLabelText('Pregunta a Claude'), 'hola');
    await userEvent.click(screen.getByRole('button', { name: 'Preguntar' }));
    expect(await screen.findByText('No se pudo preguntar: Falta el secreto')).toBeInTheDocument();
  });
});
