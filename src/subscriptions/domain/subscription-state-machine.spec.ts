import {
  InvalidTransitionError,
  SubscriptionStatus as S,
  canTransition,
  fromMercadoPagoStatus,
  isFinal,
  transition,
} from './subscription-state-machine';

describe('Máquina de estados de suscripción', () => {
  it.each([
    [S.PENDING, S.ACTIVE],
    [S.PENDING, S.CANCELLED],
    [S.ACTIVE, S.PAUSED],
    [S.PAUSED, S.ACTIVE],
    [S.ACTIVE, S.CANCELLED],
    [S.PAUSED, S.CANCELLED],
    [S.ACTIVE, S.EXPIRED],
  ])('permite %s → %s', (from, to) => {
    expect(canTransition(from, to)).toBe(true);
    expect(transition(from, to)).toBe(to);
  });

  it.each([
    [S.PENDING, S.PAUSED],
    [S.CANCELLED, S.ACTIVE],
    [S.EXPIRED, S.ACTIVE],
    [S.CANCELLED, S.PAUSED],
  ])('rechaza %s → %s', (from, to) => {
    expect(canTransition(from, to)).toBe(false);
    expect(() => transition(from, to)).toThrow(InvalidTransitionError);
  });

  it('pasar al mismo estado es un no-op', () => {
    expect(transition(S.ACTIVE, S.ACTIVE)).toBe(S.ACTIVE);
    expect(transition(S.CANCELLED, S.CANCELLED)).toBe(S.CANCELLED);
  });

  it('CANCELLED y EXPIRED son finales', () => {
    expect(isFinal(S.CANCELLED)).toBe(true);
    expect(isFinal(S.EXPIRED)).toBe(true);
    expect(isFinal(S.ACTIVE)).toBe(false);
  });

  it('mapea los estados de Mercado Pago (incluye ambas grafías de cancelado)', () => {
    expect(fromMercadoPagoStatus('pending')).toBe(S.PENDING);
    expect(fromMercadoPagoStatus('authorized')).toBe(S.ACTIVE);
    expect(fromMercadoPagoStatus('paused')).toBe(S.PAUSED);
    expect(fromMercadoPagoStatus('cancelled')).toBe(S.CANCELLED);
    expect(fromMercadoPagoStatus('canceled')).toBe(S.CANCELLED);
    expect(fromMercadoPagoStatus('expired')).toBe(S.EXPIRED);
  });
});
